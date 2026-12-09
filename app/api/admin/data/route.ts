import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { dbDiagnostics, getAdminData, getSupplier } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Faça login no painel." }, { status: 401 });
  try {
    const url = new URL(req.url);
    const requested = Number(url.searchParams.get("roundId"));
    const data = await getAdminData(Number.isFinite(requested) && requested > 0 ? requested : null);
    const roundId = data.viewRoundId || 0;
    const supplier = roundId ? await getSupplier(roundId) : { aggregated: [], perPerson: [], totalPacks: 0, totalCents: 0, text: "" };
    const unpaid = data.orders.filter((o) => o.status === "aguardando" || o.balance_due_cents > 0);
    const reminder = unpaid.length
      ? `Oi, pessoal! Lembrete do Café Especial ☕\nAinda falta o Pix de: ${unpaid.map((o) => o.name).join(", ")}.\nO pedido só vale depois do pagamento. Obrigado!`
      : "Todo mundo já pagou! 🎉";
    return NextResponse.json({ ...data, ...dbDiagnostics(), supplier, reminder });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
