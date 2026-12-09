import { NextResponse } from "next/server";
import { editOrder, getOrder } from "@/lib/store";

export const dynamic = "force-dynamic";

function validId(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && Math.trunc(n) > 0 ? Math.trunc(n) : null;
}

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

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = validId(params.id);
  if (id === null) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const order = await getOrder(id);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  return NextResponse.json({ order });
}

// Editar pedido (inclusive já pago): só muda as quantidades.
// A taxa de R$ 4,00 é uma só por pedido — a diferença é só o café.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = validId(params.id);
    if (id === null) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const body = await req.json();
    const items = validItems(body);
    if (!items) return NextResponse.json({ error: "Quantidade inválida no pedido." }, { status: 400 });
    const order = await editOrder(id, items);
    return NextResponse.json({ order });
  } catch (e) {
    return NextResponse.json({ error: String(e).replace(/^Error: /, "") }, { status: 400 });
  }
}
