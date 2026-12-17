import { hashPassword } from "./auth";
import { prisma } from "./prisma";

export const DEFAULT_SUPER_ADMIN = {
  username: "SARTHAK",
  email: "sarthak@autoflip.everonlab.in",
  password: process.env.DEFAULT_SUPER_ADMIN_PASSWORD?.trim() || "",
  fullName: "Sarthak (Super Admin)",
};

let ensuredOnce = false;

/**
 * Ensures the default Super Admin account (SARTHAK) exists if no super_admin
 * exists yet or if username SARTHAK is missing. Idempotent and safe under concurrency.
 * Needs DEFAULT_SUPER_ADMIN_PASSWORD; without it no admin is created.
 */
export async function ensureDefaultSuperAdmin(): Promise<void> {
  if (ensuredOnce) return;
  try {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: DEFAULT_SUPER_ADMIN.username, mode: "insensitive" } },
          { role: "super_admin" },
        ],
      },
      select: { id: true },
    });

    if (!existing) {
      if (!DEFAULT_SUPER_ADMIN.password) {
        console.warn("No Super Admin exists. Set DEFAULT_SUPER_ADMIN_PASSWORD to create one.");
        return;
      }
      await prisma.user.create({
        data: {
          email: DEFAULT_SUPER_ADMIN.email,
          username: DEFAULT_SUPER_ADMIN.username,
          passwordHash: hashPassword(DEFAULT_SUPER_ADMIN.password),
          fullName: DEFAULT_SUPER_ADMIN.fullName,
          role: "super_admin",
          isActive: true,
        },
      });
    }
    ensuredOnce = true;
  } catch {
    // Ignore unique race conditions during concurrent cold-start requests
  }
}
