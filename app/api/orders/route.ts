import { NextResponse } from "next/server";
import { createOrder, getOrdersByWhatsApp } from "@/lib/store";

export const dynamic = "force-dynamic";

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
    const order = await createOrder({
      name: String(body.name || "").trim(),
      whatsapp: String(body.whatsapp || "").trim(),
      comment: String(body.comment || ""),
      items: (body.items || []).map((i: { coffee_id: number; variant: string; qty: number }) => ({ coffee_id: Number(i.coffee_id), variant: i.variant === "graos" ? "graos" : "moido", qty: Number(i.qty) || 0 })),
    });
    return NextResponse.json({ order });
  } catch (e) {
    return NextResponse.json({ error: String(e).replace(/^Error: /, "") }, { status: 400 });
  }
}
