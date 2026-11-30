import { adminNotFound, getAdminSession } from "@/features/auth/admin-access";
import { getConfiguredAdmins } from "@/features/auth/admin-users";
import { apiError, privateHeaders } from "@/lib/http/api";

export async function GET() {
  try {
    if (!(await getAdminSession())) return adminNotFound();
    const admins = await getConfiguredAdmins();
    return Response.json({ success: true, admins }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load configured admins");
  }
}
