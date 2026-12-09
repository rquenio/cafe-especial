import { cookies } from "next/headers";
import { adminPassword } from "./store";
import { createHash } from "crypto";

export function adminToken(): string {
  return createHash("sha256").update(adminPassword()).digest("hex");
}
export function isAdmin(): boolean {
  return cookies().get("cafe-admin")?.value === adminToken();
}
export function adminCookieValue(): string {
  return adminToken();
}
