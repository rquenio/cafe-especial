import { NextResponse } from "next/server";
import { dbDiagnostics, dbProbe, ensureSeeded, getShop } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const preview = new URL(req.url).searchParams.get("preview") === "1";
    // Tentativa de correção: garantir o seed ANTES do getShop(),
    // exatamente como /api/seed faz — a única diferença de ordem
    // entre as duas rotas hoje.
    await ensureSeeded();
    const shop = await getShop();
    const probe = await dbProbe();
    if (preview && !shop.round) {
      // Modo de teste funciona mesmo sem rodada aberta.
      return NextResponse.json({ ...shop, ...dbDiagnostics(), db_probe: probe, round: { id: 0, label: "Rodada de teste", deadline: null, status: "open" }, preview: true });
    }
    return NextResponse.json({ ...shop, ...dbDiagnostics(), db_probe: probe, preview });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
