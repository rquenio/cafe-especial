import { NextResponse } from "next/server";
import { createOrder, getOrdersByWhatsApp } from "@/lib/store";

export const dynamic = "force-dynamic";

// Valida os itens antes de chamar o store: id e quantidade têm que ser
// números finitos, senão o Neon rejeita com
// "invalid input syntax for type integer: NaN".
function validItems(body: unknown): { coffee_id: number; variant: string; qty: number }[] | null {
  const raw = (body as { items?: unknown })?.items;
  if (!Array.isArray(raw)) return null;
  const items = raw.map((i) => {
    const it = i as { coffee_id?: unknown; variant?: unknown; qty?: unknown };
    const coffee_id = Number(it?.coffee_id);
    const qty = Number(it?.qty);
    if (!Number.isFinite(coffee_id) || !Number.isFinite(qty)) return null;
    return { coffee_id: Math.trunc(coffee_id), variant: it?.variant === "graos" ? "graos" : "moido", qty: Math.trunc(qty) };
  });
  if (items.some((i) => i === null)) return null;
  return items as { coffee_id: number; variant: string; qty: number }[];
}

export async function GET(req: Request) {
  const whatsapp = new URL(req.url).searchParams.get("whatsapp") || "";
  if (!whatsapp) return NextResponse.json({ orders: [] });
  try {
    const orders = await getOrdersByWhatsApp(whatsapp);
    return NextResponse.json({ orders });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const items = validItems(body);
    if (!items) return NextResponse.json({ error: "Quantidade inválida no pedido." }, { status: 400 });
    const order = await createOrder({
      name: String(body.name || "").trim(),
      whatsapp: String(body.whatsapp || "").trim(),
      comment: String(body.comment || ""),
      items,
    });
    return NextResponse.json({ order });
  } catch (e) {
    return NextResponse.json({ error: String(e).replace(/^Error: /, "") }, { status: 400 });
  }
}
