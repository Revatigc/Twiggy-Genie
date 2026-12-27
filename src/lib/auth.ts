import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { CommerceError } from "./types";
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const issueToken = () => randomBytes(32).toString("base64url");
export function passwordHash(password: string) { const salt = randomBytes(16).toString("hex"); return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`; }
export function verifyPassword(password: string, stored: string) { const [salt, hash] = stored.split(":"); if (!salt || !hash) return false; const actual = scryptSync(password, salt, 64); const expected = Buffer.from(hash, "hex"); return actual.length === expected.length && timingSafeEqual(actual, expected); }
export async function getUserFromToken(token?: string) {
  if (!token) throw new CommerceError("Bearer token required", 401, "UNAUTHENTICATED");
  const user = await db.user.findUnique({ where: { tokenHash: digest(token) } });
  if (!user) throw new CommerceError("Invalid or expired token", 401, "UNAUTHENTICATED");
  return user;
}
