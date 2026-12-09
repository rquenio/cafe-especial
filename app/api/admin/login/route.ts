import { NextResponse } from "next/server";
import { adminCookieValue } from "@/lib/auth";
import { adminPassword } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (String(body.password || "") !== adminPassword()) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("cafe-admin", adminCookieValue(), { httpOnly: true, path: "/", maxAge: 60 * 60 * 24 * 7, sameSite: "lax" });
  return res;
}
