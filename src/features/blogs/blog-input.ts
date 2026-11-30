import { RequestError } from "@/lib/http/api";

export const maxArticleBodyBytes = 512 * 1024;
const articleFields = ["title", "slug", "excerpt", "coverImage", "tags", "content", "status", "coAuthors"] as const;

export function inputObject(value: unknown, fields: readonly string[]) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new RequestError(400, "Expected a JSON object.");
  }
  if (Object.keys(value).some((key) => !fields.includes(key))) {
    throw new RequestError(400, "Request contains unsupported fields.");
  }
  return value as Record<string, unknown>;
}

export function inputText(value: unknown, label: string, max: number, { empty = false, trim = true } = {}) {
  if (typeof value !== "string" || value.length > max || (!empty && !value.trim())) {
    throw new RequestError(400, `${label} must ${empty ? "be text" : "be non-empty text"} of at most ${max.toLocaleString("en-US")} characters.`);
  }
  return trim ? value.trim() : value;
}

export function isArticleSlug(value: string) {
  return value.length > 0 && value.length <= 150 &&
    /^[\p{L}\p{N}][\p{L}\p{N}._~-]*$/u.test(value);
}

function coverImage(value: unknown) {
  const text = inputText(value, "Cover image", 2048, { empty: true });
  if (!text) return "";
  const url = URL.parse(text, "https://local.invalid");
  if (!url || /[\\\u0000-\u0020]/.test(text) || url.username || url.password) {
    throw new RequestError(400, "Enter a valid cover image URL.");
  }
  if (text.startsWith("/") && !text.startsWith("//") && url.origin === "https://local.invalid") return text;
  if (url.protocol === "https:" && !url.port &&
      (url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".googleusercontent.com"))) return url.href;

  throw new RequestError(400, "Use a local, Cloudinary, or Google HTTPS cover image.");
}

function list(value: unknown, label: string, limit: number) {
  if (!Array.isArray(value) || value.length > limit) {
    throw new RequestError(400, `${label} must be a list with at most ${limit} entries.`);
  }
  return value;
}

type ArticleMetadata = {
  title: string;
  slug: string;
  excerpt: string;
  coverImage?: string;
  tags: string[];
  coAuthors?: { id: string }[];
};

export function parseArticle(value: unknown, stored?: ArticleMetadata) {
  const body = inputObject(value, articleFields);
  if (!Object.keys(body).length) throw new RequestError(400, "No article changes were provided.");
  const changed = (key: keyof ArticleMetadata) => Object.hasOwn(body, key) && body[key] !== stored?.[key];
  const update: {
    title?: string;
    slug?: string;
    excerpt?: string;
    coverImage?: string;
    tags?: string[];
    content?: string;
    status?: "draft" | "published";
    coAuthorIds?: string[];
  } = {};

  if (changed("title")) update.title = inputText(body.title, "Title", 200);
  if (changed("slug")) {
    const slug = inputText(body.slug, "Slug", 150);
    if (!isArticleSlug(slug)) throw new RequestError(400, "Enter a valid article slug.");
    update.slug = slug;
  }
  if (changed("excerpt")) update.excerpt = inputText(body.excerpt, "Summary", 2000);
  if (changed("coverImage")) update.coverImage = coverImage(body.coverImage);
  const submittedTags = body.tags;
  const storedTags = stored?.tags;
  const sameTags = Array.isArray(submittedTags) && storedTags?.length === submittedTags.length &&
    submittedTags.every((tag, index) => tag === storedTags[index]);
  if (Object.hasOwn(body, "tags") && !sameTags) {
    update.tags = [...new Set(list(body.tags, "Tags", 20).map((tag) => inputText(tag, "Tag", 50).toLowerCase()))];
  }
  if (Object.hasOwn(body, "content")) update.content = inputText(body.content, "Content", 400_000, { trim: false });
  if (Object.hasOwn(body, "status")) {
    if (body.status !== "draft" && body.status !== "published") throw new RequestError(400, "Invalid publication status.");
    update.status = body.status;
  }
  if (Object.hasOwn(body, "coAuthors")) {
    const existingIds = new Set(stored?.coAuthors?.map(({ id }) => id));
    const coAuthorLimit = 20;
    const authors = list(body.coAuthors, "Co-authors", Math.max(coAuthorLimit, existingIds.size));
    update.coAuthorIds = [...new Set(authors.map((author) => {
      const entry = inputObject(author, ["id", "name", "email", "image"]);
      if (typeof entry.id === "string" && existingIds.has(entry.id)) return entry.id;
      return inputText(entry.id, "Co-author ID", 128);
    }))];
    if (update.coAuthorIds.length > coAuthorLimit && update.coAuthorIds.some((id) => !existingIds.has(id))) {
      throw new RequestError(400, `Remove existing co-authors before adding more than ${coAuthorLimit}.`);
    }
  }
  return update;
}
