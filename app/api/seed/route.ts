import { NextResponse } from "next/server";
import { dbDiagnostics, dbProbe, ensureSeeded, getShop } from "@/lib/store";

export const dynamic = "force-dynamic";

// Abra /api/seed no navegador depois de criar o banco: ele cria as
// tabelas e cadastra os 9 cafés e a primeira rodada, só se estiver vazio.
export async function GET() {
  try {
    await ensureSeeded();
    const shop = await getShop();
    const probe = await dbProbe();
    return NextResponse.json({ ok: true, seeded: true, coffees: shop.coffees.length, round: shop.round?.label || null, ...dbDiagnostics(), db_probe: probe });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
export async function POST() { return GET(); }
