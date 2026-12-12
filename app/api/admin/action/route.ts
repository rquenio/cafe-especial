import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import {
  addCoffee, clearAllOrders, confirmDifference, createRound, deleteCoffee, getReceipt, sendListsEmail, setCoffeeCatalog,
  setOrderStatus, setRoundStatus, toggleRoundCoffee, updateCoffee,
  updateRound, updateSettings,
} from "@/lib/store";

export const dynamic = "force-dynamic";

// Todo id que chega do painel passa por aqui: Number(undefined) vira NaN
// e o Neon rejeita NaN em coluna integer com
// "invalid input syntax for type integer: NaN". Id inválido vira 400
// com mensagem clara, nunca chega ao banco.
function validId(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && Math.trunc(n) > 0 ? Math.trunc(n) : null;
}
function badId() {
  return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
}

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Faça login no painel." }, { status: 401 });
  try {
    const body = await req.json();
    const a = String(body.action || "");
    let orderId: number | null;
    let roundId: number | null;
    let coffeeId: number | null;
    if (a === "confirm-order") { orderId = validId(body.orderId); if (orderId === null) return badId(); await setOrderStatus(orderId, "confirmado"); }
    else if (a === "cancel-order") { orderId = validId(body.orderId); if (orderId === null) return badId(); await setOrderStatus(orderId, "cancelado"); }
    else if (a === "confirm-difference") { orderId = validId(body.orderId); if (orderId === null) return badId(); await confirmDifference(orderId); }
    else if (a === "toggle-coffee") {
      roundId = validId(body.roundId); coffeeId = validId(body.coffeeId);
      if (roundId === null || coffeeId === null) return badId();
      await toggleRoundCoffee(roundId, coffeeId, Boolean(body.active));
    }
    else if (a === "add-coffee") await addCoffee(body.coffee || {});
    else if (a === "update-coffee") { coffeeId = validId(body.coffeeId); if (coffeeId === null) return badId(); await updateCoffee(coffeeId, body.coffee || {}); }
    else if (a === "delete-coffee") { coffeeId = validId(body.coffeeId); if (coffeeId === null) return badId(); await deleteCoffee(coffeeId); }
    else if (a === "catalog-coffee") { coffeeId = validId(body.coffeeId); if (coffeeId === null) return badId(); await setCoffeeCatalog(coffeeId, Boolean(body.active)); }
    else if (a === "update-round") { roundId = validId(body.roundId); if (roundId === null) return badId(); await updateRound(roundId, String(body.label || ""), body.deadline || null); }
    else if (a === "set-round-status") {
      roundId = validId(body.roundId); if (roundId === null) return badId();
      const result = await setRoundStatus(roundId, body.status === "closed" ? "closed" : "open");
      return NextResponse.json({ ok: true, email: result.email });
    }
    else if (a === "send-lists-email") {
      roundId = validId(body.roundId); if (roundId === null) return badId();
      const email = await sendListsEmail(roundId);
      return NextResponse.json({ ok: true, email });
    }
    else if (a === "create-round") await createRound(String(body.label || "Nova rodada"), body.deadline || null);
    else if (a === "clear-orders") {
      const deleted = await clearAllOrders();
      return NextResponse.json({ ok: true, deleted });
    }
    else if (a === "update-settings") await updateSettings(body.settings || {});
    else if (a === "receipt") {
      orderId = validId(body.orderId); if (orderId === null) return badId();
      const r = await getReceipt(orderId);
      return NextResponse.json({ receipt: r });
    } else return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    // Mensagem limpa, sem o prefixo "Error: " — o painel mostra esse
    // texto direto para o organizador.
    return NextResponse.json({ error: (e as Error)?.message || String(e) }, { status: 500 });
  }
}
