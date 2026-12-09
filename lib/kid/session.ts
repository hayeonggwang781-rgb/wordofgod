import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";

// 아이는 이름만으로 들어온다. 서버가 서명한 쿠키에 '어느 아이인지'만 담는다.
export const KID_COOKIE = "amsong_kid";
const MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30일

function key() {
  return new TextEncoder().encode(serverEnv.kidSessionSecret);
}

export async function signKidToken(childId: string): Promise<string> {
  return new SignJWT({ v: 1 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(childId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SEC}s`)
    .setAudience("amsong-kid")
    .sign(key());
}

export async function verifyKidToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { audience: "amsong-kid", algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function setKidCookie(childId: string): Promise<void> {
  const store = await cookies();
  store.set(KID_COOKIE, await signKidToken(childId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function clearKidCookie(): Promise<void> {
  (await cookies()).delete(KID_COOKIE);
}

export async function readKidChildId(): Promise<string | null> {
  const token = (await cookies()).get(KID_COOKIE)?.value;
  return token ? verifyKidToken(token) : null;
}
