import "server-only";

import { ObjectId } from "mongodb";
import { ADMIN_USER_IDS } from "@/config/admins";
import client from "@/lib/mongodb-client";
import { RequestError } from "@/lib/http/api";

export async function getConfiguredAdmins(ids: readonly string[] = ADMIN_USER_IDS) {
  const objectIds = ids.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const records = await client.db().collection<{ _id: ObjectId | string }>("user")
    .find({ _id: { $in: [...ids, ...objectIds] } })
    .project<{ _id: ObjectId | string; name?: string; email?: string; image?: string }>({
      _id: 1, name: 1, email: 1, image: 1,
    }).toArray();
  return records.map((user) => ({
    id: String(user._id),
    name: user.name || "Admin",
    email: user.email || "",
    image: user.image || "",
  }));
}

export async function resolveCoAuthors(ids: string[], authorId: string) {
  if (ids.some((id) => id === authorId || !ADMIN_USER_IDS.includes(id))) {
    throw new RequestError(400, "Select eligible admins as co-authors.");
  }
  if (!ids.length) return [];
  const users = await getConfiguredAdmins(ids);
  const byId = new Map(users.map((user) => [user.id, user]));
  return ids.map((id) => {
    const user = byId.get(id);
    if (!user) throw new RequestError(400, "A selected co-author is unavailable.");
    return user;
  });
}
