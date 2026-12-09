import { NextResponse } from "next/server";
import { dbDiagnostics, getShop } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const preview = new URL(req.url).searchParams.get("preview") === "1";
    const shop = await getShop();
    if (preview && !shop.round) {
      // Modo de teste funciona mesmo sem rodada aberta.
      return NextResponse.json({ ...shop, ...dbDiagnostics(), round: { id: 0, label: "Rodada de teste", deadline: null, status: "open" }, preview: true });
    }
    return NextResponse.json({ ...shop, ...dbDiagnostics(), preview });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
