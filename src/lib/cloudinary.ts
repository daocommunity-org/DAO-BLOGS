import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export interface UploadResult {
  url: string;
  public_id: string;
  asset_id: string;
  width?: number;
  height?: number;
  format?: string;
}

export async function uploadImageToCloudinary(
  buffer: Buffer,
  publicId: string,
  folder: string,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        asset_folder: folder,
        overwrite: false,
        resource_type: "image",
        allowed_formats: ["png", "jpg", "jpeg", "webp", "gif"],
        transformation: [
          { quality: "auto", fetch_format: "auto" }
        ],
      },
      (error, result?: UploadApiResponse) => {
        if (error || !result) {
          reject(error || new Error("Failed to upload image to Cloudinary"));
        } else {
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            asset_id: result.asset_id,
            width: result.width,
            height: result.height,
            format: result.format,
          });
        }
      }
    );

    uploadStream.end(buffer);
  });
}
