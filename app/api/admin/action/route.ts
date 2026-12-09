import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import {
  addCoffee, confirmDifference, createRound, getReceipt, setCoffeeCatalog,
  setOrderStatus, setRoundStatus, toggleRoundCoffee, updateCoffee,
  updateRound, updateSettings,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Faça login no painel." }, { status: 401 });
  try {
    const body = await req.json();
    const a = String(body.action || "");
    if (a === "confirm-order") await setOrderStatus(Number(body.orderId), "confirmado");
    else if (a === "cancel-order") await setOrderStatus(Number(body.orderId), "cancelado");
    else if (a === "confirm-difference") await confirmDifference(Number(body.orderId));
    else if (a === "toggle-coffee") await toggleRoundCoffee(Number(body.roundId), Number(body.coffeeId), Boolean(body.active));
    else if (a === "add-coffee") await addCoffee(body.coffee || {});
    else if (a === "update-coffee") await updateCoffee(Number(body.coffeeId), body.coffee || {});
    else if (a === "catalog-coffee") await setCoffeeCatalog(Number(body.coffeeId), Boolean(body.active));
    else if (a === "update-round") await updateRound(Number(body.roundId), String(body.label || ""), body.deadline || null);
    else if (a === "set-round-status") await setRoundStatus(Number(body.roundId), body.status === "closed" ? "closed" : "open");
    else if (a === "create-round") await createRound(String(body.label || "Nova rodada"), body.deadline || null);
    else if (a === "update-settings") await updateSettings(body.settings || {});
    else if (a === "receipt") {
      const r = await getReceipt(Number(body.orderId));
      return NextResponse.json({ receipt: r });
    } else return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
