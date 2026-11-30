import { randomUUID } from "node:crypto";
import { adminNotFound, getAdminSession } from "@/features/auth/admin-access";
import { uploadImageToCloudinary } from "@/lib/cloudinary";
import { apiError, enforceRateLimit, privateHeaders, readBody, RequestError, requireSameOrigin } from "@/lib/http/api";
import client from "@/lib/mongodb-client";
import sharp from "sharp";

const maxFileSize = 10 * 1024 * 1024;
const maxMultipartSize = maxFileSize + 32 * 1024;
const uploadFolders = ["dao-blogs", "dao-blogs/covers", "dao-blogs/content"];
const maxImagePixels = 40_000_000;

function imageMime(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "image/gif";
  return null;
}

async function validateImage(bytes: Buffer, type: string) {
  if (imageMime(bytes) !== type) {
    throw new RequestError(415, "Choose a valid PNG, JPEG, WebP, or GIF image.");
  }
  const metadata = await sharp(bytes, { limitInputPixels: maxImagePixels }).metadata().catch(() => null);
  if (!metadata?.width || !metadata.height) {
    throw new RequestError(415, "The image is invalid or its dimensions are too large.");
  }
  const pixels = metadata.width * (metadata.pageHeight ?? metadata.height) * (metadata.pages ?? 1);
  if (pixels > maxImagePixels) throw new RequestError(413, "The image dimensions are too large.");
}

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();
    requireSameOrigin(request);
    await enforceRateLimit("image-upload", session.user.id, 10);

    const type = request.headers.get("content-type");
    if (!type || type.split(";")[0].trim().toLowerCase() !== "multipart/form-data") {
      throw new RequestError(415, "Send a multipart image upload.");
    }
    const body = await readBody(request, maxMultipartSize);
    let formData: FormData;
    try {
      formData = await new Response(Uint8Array.from(body), { headers: { "Content-Type": type } }).formData();
    } catch {
      throw new RequestError(400, "Invalid image upload.");
    }

    const files = formData.getAll("file");
    const file = files[0];
    const folder = formData.get("folder") ?? "dao-blogs";
    if (files.length !== 1 || !(file instanceof File) || !file.size) {
      throw new RequestError(400, "Choose one non-empty image.");
    }
    if (typeof folder !== "string" || !uploadFolders.includes(folder) || formData.getAll("folder").length > 1) {
      throw new RequestError(400, "Invalid upload destination.");
    }
    if (file.size > maxFileSize) throw new RequestError(413, "Images must be 10 MB or smaller.");

    const bytes = Buffer.from(await file.arrayBuffer());
    await validateImage(bytes, file.type);

    // Reserve ownership before the external write so a failed metadata update cannot orphan the asset.
    const uploads = client.db().collection("uploadAssets");
    const publicId = `${folder}/${randomUUID()}`;
    const { insertedId } = await uploads.insertOne({
      publicId,
      uploaderId: session.user.id,
      createdAt: new Date(),
    }, { writeConcern: { w: "majority" } });
    const asset = await uploadImageToCloudinary(bytes, publicId, folder);
    await uploads.updateOne({ _id: insertedId }, {
      $set: { assetId: asset.asset_id, url: asset.url },
    }, { timeoutMS: 5000 }).catch((error: unknown) => {
      console.error("Record uploaded asset details", publicId, error);
    });

    return Response.json({
      success: true,
      url: asset.url,
      public_id: asset.public_id,
      width: asset.width,
      height: asset.height,
      format: asset.format,
    }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Upload admin image");
  }
}
