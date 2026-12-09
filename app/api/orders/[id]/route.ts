import { NextResponse } from "next/server";
import { editOrder, getOrder } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const order = await getOrder(Number(params.id));
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  return NextResponse.json({ order });
}

// Editar pedido (inclusive já pago): só muda as quantidades.
// A taxa de R$ 4,00 é uma só por pedido — a diferença é só o café.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const order = await editOrder(Number(params.id), (body.items || []).map((i: { coffee_id: number; variant: string; qty: number }) => ({ coffee_id: Number(i.coffee_id), variant: i.variant === "graos" ? "graos" : "moido", qty: Number(i.qty) || 0 })));
    return NextResponse.json({ order });
  } catch (e) {
    return NextResponse.json({ error: String(e).replace(/^Error: /, "") }, { status: 400 });
  }
}
