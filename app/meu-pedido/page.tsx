"use client";
import { useEffect, useState } from "react";

type Order = { id: number; name: string; whatsapp: string; status: string; total_cents: number; paid_cents: number; balance_due_cents: number; credit_cents: number; receipt_sent: boolean; comment: string; items: { coffee_id: number; coffee_name?: string; variant: string; qty: number }[] };
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Detalhamento do total: subtotal do café + taxa (uma vez só por pedido) = total.
const breakdown = (total: number, fee: number) => total > 0 ? `${brl(total - fee)} + ${brl(fee)} de taxa = ${brl(total)}` : "";
const statusText: Record<string, string> = { aguardando: "⏳ Aguardando pagamento", confirmado: "✅ Confirmado", cancelado: "❌ Cancelado" };

export default function MeuPedido() {
  const [whatsapp, setWhatsapp] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [shop, setShop] = useState<{ settings: { pix_key: string; pack_price_cents: number; fee_cents: number }; round: { id: number; label: string; deadline: string | null; status: string } | null; coffees: { id: number; name: string; active: boolean }[] } | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<Order | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState("");

  useEffect(() => { fetch("/api/shop").then((r) => r.json()).then(setShop).catch(() => {}); }, []);

  async function search() {
    setErr(""); setMsg("");
    const res = await fetch(`/api/orders?whatsapp=${encodeURIComponent(whatsapp)}`);
    const data = await res.json();
    setOrders(data.orders || []);
    if (!data.orders?.length) setErr("Não achei nenhum pedido com esse WhatsApp. Confira o número.");
  }

  function startEdit(o: Order) {
    const q: Record<string, number> = {};
    o.items.forEach((i) => { q[`${i.coffee_id}-${i.variant}`] = i.qty; });
    setQty(q); setEditing(o);
  }

  const packs = Object.values(qty).reduce((s, q) => s + q, 0);
  const newTotal = editing && shop ? (packs > 0 ? packs * shop.settings.pack_price_cents + shop.settings.fee_cents : 0) : 0;
  const diff = editing ? newTotal - editing.paid_cents : 0;

  async function saveEdit() {
    if (!editing) return;
    const items = Object.entries(qty).filter(([, q]) => q > 0).map(([k, q]) => { const [coffee_id, variant] = k.split("-"); return { coffee_id: Number(coffee_id), variant, qty: q }; });
    const res = await fetch(`/api/orders/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) });
    const data = await res.json();
    if (!res.ok) { setErr(data.error || "Não consegui salvar a edição."); return; }
    setEditing(null); setMsg("Pedido editado! " + (data.order.balance_due_cents > 0 ? `Falta pagar ${brl(data.order.balance_due_cents)} (só o café a mais — sem nova taxa).` : data.order.credit_cents > 0 ? `Sobrou ${brl(data.order.credit_cents)} para devolver/acertar com o organizador.` : "Total sem mudança."));
    search();
  }

  async function uploadReceipt(orderId: number, file: File, kind: string) {
    const fd = new FormData(); fd.append("file", file); fd.append("kind", kind);
    const res = await fetch(`/api/orders/${orderId}/receipt`, { method: "POST", body: fd });
    setMsg(res.ok ? "Comprovante enviado! Aguarde a confirmação do organizador." : "Não consegui enviar o comprovante.");
    search();
  }

  return (
    <div>
      <h1>Meu pedido</h1>
      <p className="big">Digite o mesmo WhatsApp que você usou no pedido.</p>
      <div className="card">
        <label>Seu WhatsApp</label>
        <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="(21) 99999-9999" />
        <button onClick={search}>Buscar meus pedidos</button>
        {err && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{err}</p>}
        {msg && <p><b>{msg}</b></p>}
      </div>

      {orders.map((o) => (
        <div className="card" key={o.id}>
          <h2 style={{ marginTop: 0 }}>Pedido #{o.id} — {statusText[o.status] || o.status}</h2>
          <p><b>{o.name}</b></p>
          {o.items.map((i) => <p key={`${i.coffee_id}-${i.variant}`}>{i.qty}x {i.coffee_name} — {i.variant === "moido" ? "moído" : "em grãos"} (500g)</p>)}
          <p>Total: <b>{brl(o.total_cents)}</b> <span className="muted">({shop ? breakdown(o.total_cents, shop.settings.fee_cents) : ""})</span> • Já pago: {brl(o.paid_cents)}</p>
          {o.balance_due_cents > 0 && <p style={{ color: "#b91c1c", fontWeight: 700 }}>⚠️ Falta pagar: {brl(o.balance_due_cents)}{o.status === "confirmado" ? " (só o café a mais — sem nova taxa)" : ""} — sem pagar, o pedido NÃO vale.</p>}
          {o.credit_cents > 0 && <p><b>Valor a devolver/acertar: {brl(o.credit_cents)}</b> — fale com o organizador.</p>}
          {o.status !== "cancelado" && (
            <div>
              <button className="secondary" onClick={() => startEdit(o)}>Editar pedido</button>{" "}
              <label style={{ display: "block", marginTop: 12 }}>Enviar comprovante (imagem ou PDF)</label>
              <input type="file" accept="image/*,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadReceipt(o.id, f, o.balance_due_cents > 0 && o.status === "confirmado" ? "diferenca" : "pagamento"); }} />
              <p className="muted">Se você editou um pedido já pago e aumentou a quantidade, envie o comprovante só da diferença.</p>
            </div>
          )}
        </div>
      ))}

      {editing && shop && (
        <div className="card">
          <h2>Editar pedido #{editing.id}</h2>
          <p>Você pode editar enquanto a rodada estiver aberta e antes do prazo. A taxa de R$ 4,00 é uma só por pedido — se aumentar, você paga só o café a mais.</p>
          {shop.coffees.filter((c) => c.active).map((c) => (
            <div key={c.id}>
              <b>{c.name}</b>
              {(["moido", "graos"] as const).map((v) => (
                <div className="qty" key={v}>
                  <span>{v === "moido" ? "Moído" : "Em grãos"}</span>
                  <button type="button" onClick={() => setQty((q) => ({ ...q, [`${c.id}-${v}`]: Math.max(0, Math.min(10, (q[`${c.id}-${v}`] || 0) - 1)) }))}>−</button>
                  <span>{qty[`${c.id}-${v}`] || 0}</span>
                  <button type="button" onClick={() => setQty((q) => ({ ...q, [`${c.id}-${v}`]: Math.max(0, Math.min(10, (q[`${c.id}-${v}`] || 0) + 1)) }))}>+</button>
                </div>
              ))}
            </div>
          ))}
          <p className="big">Novo total: <b>{brl(newTotal)}</b> <span className="muted">({breakdown(newTotal, shop.settings.fee_cents)})</span> • Já pago: {brl(editing.paid_cents)} • {diff > 0 ? `Falta pagar (só café): ${brl(diff)}` : diff < 0 ? `A devolver: ${brl(-diff)}` : "Sem diferença"}</p>
          <button onClick={saveEdit} disabled={packs === 0}>Salvar edição</button>{" "}
          <button className="secondary" onClick={() => setEditing(null)}>Cancelar edição</button>
        </div>
      )}
    </div>
  );
}
