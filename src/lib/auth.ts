import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "vitrine_admin_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 dias

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? "";
}

export function isAdminPasswordConfigured(): boolean {
  return getAdminPassword().length > 0;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function getSigningKey(password: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`vitrine-adocao-session-key:${password}`, "utf8")
    .digest();
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  if (!expected || !candidate) return false;
  const expectedHash = sha256Buffer(expected);
  const candidateHash = sha256Buffer(candidate);
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

export function createSessionToken(): string {
  const password = getAdminPassword();
  if (!password) {
    throw new Error("ADMIN_PASSWORD não configurada no ambiente.");
  }

  const expiresAt = Date.now() + SESSION_DURATION_SECONDS * 1000;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: expiresAt, n: nonce }),
    "utf8"
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", getSigningKey(password))
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  const password = getAdminPassword();
  if (!password || !token) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, providedSignature] = parts;
  if (!payload || !providedSignature) return false;

  const expectedSignature = crypto
    .createHmac("sha256", getSigningKey(password))
    .update(payload)
    .digest("base64url");

  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  const providedBuf = Buffer.from(providedSignature, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { v?: number; exp?: number };

    if (parsed.v !== 1 || typeof parsed.exp !== "number") return false;
    return parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getAdminSessionCookieOptions() {
  return {
    name: ADMIN_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
