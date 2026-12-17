import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "./auth";
import { getCurrentSessionUser } from "./auth-server";

export async function requireUser() {
  if (!isDatabaseConfigured()) {
    return { configured: false as const, user: null };
  }
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login");
  }
  return { configured: true as const, user };
}

export async function requireSuperAdmin() {
  const res = await requireUser();
  if (!res.configured || !res.user) return res;
  if (res.user.role !== "super_admin") {
    redirect("/dashboard");
  }
  return res;
}
