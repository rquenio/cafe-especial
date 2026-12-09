"use client";
import { useEffect, useState } from "react";

type Coffee = { id: number; name: string; region: string; variety: string; notes: string; sweetness: string; acidity: string; body: string; active_catalog: boolean; active?: boolean };
type Order = { id: number; name: string; whatsapp: string; status: string; total_cents: number; paid_cents: number; balance_due_cents: number; credit_cents: number; receipt_sent: boolean; comment: string; items: { coffee_id: number; coffee_name?: string; variant: string; qty: number }[] };
type Data = {
  settings: { pix_key: string; pack_price_cents: number; fee_cents: number; list_price_cents: number };
  round: { id: number; label: string; deadline: string | null; status: string } | null;
  rounds: { id: number; label: string; deadline: string | null; status: string }[];
  coffees: Coffee[]; orders: Order[];
  supplier: { aggregated: { coffee: string; variant: string; qty: number }[]; totalPacks: number; totalCents: number; text: string };
  reminder: string;
};
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Detalhamento do total: subtotal do café + taxa (uma vez só por pedido) = total.
const breakdown = (total: number, fee: number) => total > 0 ? `${brl(total - fee)} + ${brl(fee)} de taxa = ${brl(total)}` : "";

export default function Painel() {
  const [pw, setPw] = useState("");
  const [logged, setLogged] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("pedidos");
  const [msg, setMsg] = useState("");
  const [newCoffee, setNewCoffee] = useState({ name: "", region: "", variety: "", notes: "" });
  const [roundLabel, setRoundLabel] = useState("");
  const [roundDeadline, setRoundDeadline] = useState("");
  const [newRoundLabel, setNewRoundLabel] = useState("");
  const [newRoundDeadline, setNewRoundDeadline] = useState("");

  async function load() {
    const res = await fetch("/api/admin/data");
    if (!res.ok) { setLogged(false); return; }
    const d = await res.json();
    setData(d); setLogged(true);
    setRoundLabel(d.round?.label || ""); setRoundDeadline(d.round?.deadline || "");
  }
  useEffect(() => { load(); }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (!res.ok) { setErr("Senha incorreta. Tente de novo."); return; }
    setErr(""); load();
  }

  async function act(body: Record<string, unknown>) {
    // Trava de segurança: ações que precisam de rodada nunca mandam
    // roundId vazio — Number(undefined) vira NaN e o banco rejeita.
    if (["update-round", "set-round-status", "toggle-coffee"].includes(String(body.action)) && (body.roundId === undefined || body.roundId === null)) {
      setMsg("Não há rodada aberta. Crie uma nova rodada na aba “Rodada e preços”.");
      return;
    }
    const res = await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) setMsg(d.error || "Não consegui fazer isso.");
    else setMsg("Pronto! ✅");
    load();
  }

  if (!logged) {
    return (
      <div>
        <h1>Painel do organizador</h1>
        <p>Só você entra aqui, com a senha do organizador.</p>
        <form onSubmit={login} className="card">
          <label>Senha do organizador</label>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Digite a senha" />
          <button>Entrar no painel</button>
          {err && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{err}</p>}
        </form>
      </div>
    );
  }
  if (!data) return <p>Carregando o painel…</p>;

  const unpaid = data.orders.filter((o) => o.status === "aguardando" || o.balance_due_cents > 0);
  const confirmed = data.orders.filter((o) => o.status === "confirmado");

  return (
    <div>
      <h1>Painel do organizador</h1>
      <p>Rodada atual: <b>{data.round?.label || "nenhuma"}</b> — {data.round?.status === "open" ? "🟢 Recebendo pedidos agora" : "🔴 Pedidos encerrados"}{data.round?.deadline ? ` • Prazo: ${new Date(data.round.deadline + "T12:00:00").toLocaleDateString("pt-BR")}` : " • Sem prazo definido"}</p>
      {msg && <p><b>{msg}</b></p>}
      <div className="tabs">
        <button className={tab === "pedidos" ? "" : "secondary"} onClick={() => setTab("pedidos")}>Pedidos ({data.orders.length})</button>
        <button className={tab === "cafes" ? "" : "secondary"} onClick={() => setTab("cafes")}>Cafés</button>
        <button className={tab === "rodada" ? "" : "secondary"} onClick={() => setTab("rodada")}>Rodada e preços</button>
        <button className={tab === "fornecedor" ? "" : "secondary"} onClick={() => setTab("fornecedor")}>Lista do fornecedor</button>
        <button className={tab === "teste" ? "" : "secondary"} onClick={() => setTab("teste")}>Modo de teste</button>
      </div>

      {tab === "pedidos" && (
        <div>
          <div className="card">
            <h2>Lembrete para o grupo</h2>
            <p>{unpaid.length ? `Falta pagar: ${unpaid.map((o) => o.name).join(", ")}` : "Todo mundo já pagou! 🎉"}</p>
            <pre>{data.reminder}</pre>
            <button className="secondary" onClick={() => navigator.clipboard?.writeText(data.reminder)}>Copiar lembrete</button>
          </div>
          {data.orders.map((o) => (
            <div className="card" key={o.id}>
              <h2 style={{ marginTop: 0 }}>#{o.id} — {o.name} — {o.status === "aguardando" ? "⏳ Aguardando pagamento" : o.status === "confirmado" ? "✅ Confirmado" : "❌ Cancelado"}</h2>
              <p>WhatsApp: {o.whatsapp}</p>
              {o.items.map((i) => <p key={`${i.coffee_id}-${i.variant}`}>{i.qty}x {i.coffee_name} — {i.variant === "moido" ? "moído" : "em grãos"}</p>)}
              <p>Total: <b>{brl(o.total_cents)}</b> <span className="muted">({breakdown(o.total_cents, data.settings.fee_cents)})</span> • Já pago: {brl(o.paid_cents)}{o.balance_due_cents > 0 && <> • <b style={{ color: "#b91c1c" }}>Falta {brl(o.balance_due_cents)} da diferença</b></>}{o.credit_cents > 0 && <> • <b>Devolver {brl(o.credit_cents)}</b></>}</p>
              {o.comment && <p>Comentário: {o.comment}</p>}
              {o.receipt_sent && <p>📎 Comprovante enviado — <button className="secondary" onClick={async () => { const r = await (await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "receipt", orderId: o.id }) })).json(); const url = r.receipt?.blob_url || r.receipt?.data_base64; if (url) window.open(url, "_blank"); else alert("Não consegui abrir o comprovante."); }}>Ver comprovante</button></p>}
              {o.status === "aguardando" && <button onClick={() => act({ action: "confirm-order", orderId: o.id })}>Confirmar pagamento</button>}{" "}
              {o.balance_due_cents > 0 && o.status === "confirmado" && <button onClick={() => act({ action: "confirm-difference", orderId: o.id })}>Confirmar diferença</button>}{" "}
              {o.status !== "cancelado" && <button className="danger" onClick={() => { if (confirm("Cancelar este pedido?")) act({ action: "cancel-order", orderId: o.id }); }}>Cancelar</button>}
            </div>
          ))}
          {data.orders.length === 0 && <p>Nenhum pedido ainda nesta rodada.</p>}
        </div>
      )}

      {tab === "cafes" && (
        <div>
          <p>Ligue ou desligue os cafés desta rodada. Café desligado some da loja.</p>
          {data.coffees.map((c) => (
            <div className="card" key={c.id}>
              <h2 style={{ marginTop: 0 }}>{c.name} {c.active ? "🟢 na rodada" : "⚪ fora desta rodada"}</h2>
              <p>{c.region} • {c.variety} • {c.notes}</p>
              <button disabled={!data.round} onClick={() => act({ action: "toggle-coffee", roundId: data.round?.id, coffeeId: c.id, active: !c.active })}>{c.active ? "Desligar nesta rodada" : "Ligar nesta rodada"}</button>
              {!data.round && <p className="muted">Sem rodada aberta, não dá para ligar/desligar cafés. Crie uma nova rodada na aba “Rodada e preços”.</p>}
              <div style={{ marginTop: 12 }}>
                <label>Doçura (opcional)</label><input defaultValue={c.sweetness} id={`sw-${c.id}`} />
                <label>Acidez (opcional)</label><input defaultValue={c.acidity} id={`ac-${c.id}`} />
                <label>Corpo (opcional)</label><input defaultValue={c.body} id={`bo-${c.id}`} />
                <button className="secondary" onClick={() => { const el = (id: string) => (document.getElementById(id) as HTMLInputElement)?.value || ""; act({ action: "update-coffee", coffeeId: c.id, coffee: { name: c.name, region: c.region, variety: c.variety, notes: c.notes, sweetness: el(`sw-${c.id}`), acidity: el(`ac-${c.id}`), body: el(`bo-${c.id}`) } }); }}>Salvar doçura/acidez/corpo</button>
              </div>
            </div>
          ))}
          <div className="card">
            <h2>Cadastrar café novo</h2>
            <label>Nome *</label><input value={newCoffee.name} onChange={(e) => setNewCoffee({ ...newCoffee, name: e.target.value })} />
            <label>Região</label><input value={newCoffee.region} onChange={(e) => setNewCoffee({ ...newCoffee, region: e.target.value })} placeholder="Ex.: SUL/MG" />
            <label>Variedade</label><input value={newCoffee.variety} onChange={(e) => setNewCoffee({ ...newCoffee, variety: e.target.value })} placeholder="Ex.: Bourbon Amarelo" />
            <label>Notas de sabor</label><input value={newCoffee.notes} onChange={(e) => setNewCoffee({ ...newCoffee, notes: e.target.value })} placeholder="Ex.: chocolate / nozes" />
            <button onClick={() => { if (!newCoffee.name.trim()) { setMsg("Escreva o nome do café."); return; } act({ action: "add-coffee", coffee: newCoffee }); setNewCoffee({ name: "", region: "", variety: "", notes: "" }); }}>Adicionar café</button>
          </div>
        </div>
      )}

      {tab === "rodada" && (
        <div>
          <div className="card">
            <h2>Rodada atual</h2>
            {!data.round ? (
              <p><b>Não há rodada aberta. Crie uma nova rodada abaixo, no card “Abrir rodada do mês seguinte”.</b></p>
            ) : (
              <>
                <label>Nome da rodada</label><input value={roundLabel} onChange={(e) => setRoundLabel(e.target.value)} placeholder="Ex.: Dezembro 2026" />
                <label>Prazo (data final para pedir)</label><input type="date" value={roundDeadline} onChange={(e) => setRoundDeadline(e.target.value)} />
                <button onClick={() => act({ action: "update-round", roundId: data.round?.id, label: roundLabel, deadline: roundDeadline || null })}>Salvar nome e prazo</button>
                <p style={{ marginTop: 16 }}>
                  {data.round?.status === "open"
                    ? <button className="danger" onClick={() => act({ action: "set-round-status", roundId: data.round?.id, status: "closed" })}>Encerrar pedidos</button>
                    : <button onClick={() => act({ action: "set-round-status", roundId: data.round?.id, status: "open" })}>Reabrir pedidos</button>}
                </p>
                <p className="muted">Ao encerrar, a loja mostra “Pedidos encerrados” e bloqueia novos pedidos, mas os pedidos e a lista do fornecedor continuam visíveis aqui.</p>
              </>
            )}
          </div>
          <div className="card">
            <h2>Abrir rodada do mês seguinte</h2>
            <label>Nome da nova rodada</label><input value={newRoundLabel} onChange={(e) => setNewRoundLabel(e.target.value)} placeholder="Ex.: Janeiro 2027" />
            <label>Prazo</label><input type="date" value={newRoundDeadline} onChange={(e) => setNewRoundDeadline(e.target.value)} />
            <button onClick={() => act({ action: "create-round", label: newRoundLabel || "Nova rodada", deadline: newRoundDeadline || null })}>Criar nova rodada</button>
            <p className="muted">Criar uma nova rodada encerra a atual e já liga todos os cafés do catálogo na nova.</p>
          </div>
          <div className="card">
            <h2>Preços</h2>
            <p>Pacote de 500g: {brl(data.settings.pack_price_cents)} (referência: {brl(data.settings.list_price_cents)}) • Taxa por pedido: {brl(data.settings.fee_cents)} • Pix: {data.settings.pix_key}</p>
            <p className="muted">Para mudar preços ou a chave Pix, edite as configurações no Vercel (variáveis de ambiente) ou peça ajuda ao Muse.</p>
          </div>
        </div>
      )}

      {tab === "fornecedor" && (
        <div className="card">
          <h2>Lista do fornecedor — só pedidos confirmados ({confirmed.length})</h2>
          {data.supplier.aggregated.map((a) => <p key={`${a.coffee}-${a.variant}`}>{a.qty}x {a.coffee} — {a.variant === "moido" ? "moído" : "em grãos"} (500g)</p>)}
          <p><b>Total: {data.supplier.totalPacks} pacotes ({(data.supplier.totalPacks / 2).toLocaleString("pt-BR")} kg)</b></p>
          {confirmed.length > 0 && <p><b>Valores: {brl(data.supplier.totalCents - confirmed.length * data.settings.fee_cents)} de café + {brl(confirmed.length * data.settings.fee_cents)} de taxa = {brl(data.supplier.totalCents)}</b> <span className="muted">(taxa de {brl(data.settings.fee_cents)} uma vez só por pedido)</span></p>}
          <pre>{data.supplier.text}</pre>
          <button className="secondary" onClick={() => navigator.clipboard?.writeText(data.supplier.text)}>Copiar lista</button>
          <h2>Por pessoa</h2>
          {confirmed.map((o) => <p key={o.id}><b>{o.name}:</b> {o.items.map((i) => `${i.qty}x ${i.coffee_name} (${i.variant === "moido" ? "moído" : "grãos"})`).join(", ")} — {brl(o.total_cents)} ({breakdown(o.total_cents, data.settings.fee_cents)})</p>)}
        </div>
      )}

      {tab === "teste" && (
        <div className="card">
          <h2>Modo de teste</h2>
          <p>Veja a loja como os amigos veem e faça um pedido completo, sem salvar nada. Funciona mesmo com os pedidos encerrados.</p>
          <a href="/?preview=1" target="_blank" rel="noreferrer"><button>Abrir modo de teste</button></a>
          <p className="muted">No modo de teste aparece o banner “MODO DE TESTE — nada aqui é salvo” e nenhum pedido de teste entra na lista do fornecedor.</p>
        </div>
      )}
    </div>
  );
}
