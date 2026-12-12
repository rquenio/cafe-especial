"use client";
import { useEffect, useRef, useState } from "react";

type Coffee = { id: number; name: string; region: string; variety: string; notes: string; sweetness: string; acidity: string; body: string; active_catalog: boolean; active?: boolean; photo?: string | null };
type Order = { id: number; round_number?: number; name: string; whatsapp: string; status: string; total_cents: number; paid_cents: number; balance_due_cents: number; credit_cents: number; receipt_sent: boolean; comment: string; items: { coffee_id: number; coffee_name?: string; variant: string; qty: number }[] };
type Data = {
  settings: { pix_key: string; pack_price_cents: number; fee_cents: number; list_price_cents: number; list_email_1: string; list_email_2: string };
  round: { id: number; label: string; deadline: string | null; status: string } | null;
  rounds: { id: number; label: string; deadline: string | null; status: string }[];
  viewRoundId: number | null;
  viewRound: { id: number; label: string; deadline: string | null; status: string } | null;
  coffees: Coffee[]; orders: Order[];
  supplier: { aggregated: { coffee: string; variant: string; qty: number }[]; totalPacks: number; totalCents: number; text: string; deliveryText: string };
  reminder: string;
};
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Detalhamento do total: subtotal do café + frete (uma vez só por pedido) = total.
const breakdown = (total: number, fee: number) => total > 0 ? `${brl(total - fee)} + ${brl(fee)} de frete = ${brl(total)}` : "";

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
  // Emails cadastrados para receber as listas quando a rodada fecha.
  const [listEmail1, setListEmail1] = useState("");
  const [listEmail2, setListEmail2] = useState("");
  const [clearing, setClearing] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  // Contador que muda a cada load(): os campos de doçura/acidez/corpo
  // são uncontrolled (defaultValue) e o React não atualiza o valor
  // deles quando os dados mudam — sem remontar o card, o valor salvo
  // não reaparecia no campo depois de salvar. A chave do card inclui
  // esse contador, então cada load remonta os campos com o valor salvo.
  const [coffeeRefresh, setCoffeeRefresh] = useState(0);
  // Feedback imediato de clique: enquanto uma ação está no servidor, o
  // botão fica desabilitado e mostra o que está acontecendo ("Salvando...",
  // "Confirmando..." etc.), para não parecer que o clique não pegou.
  // O ref bloqueia duplo clique no mesmo instante (antes do React
  // redesenhar o botão desabilitado).
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState("");
  const busyRef = useRef<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  type ReceiptView = { url: string; filename: string; mime: string };
  const [receipts, setReceipts] = useState<Record<number, ReceiptView>>({});
  const [receiptLoading, setReceiptLoading] = useState<Record<number, boolean>>({});
  const [receiptErr, setReceiptErr] = useState<Record<number, string>>({});
  // Confirmação de cancelamento em dois passos, sem window.confirm:
  // o 1º clique só arma a confirmação (o botão muda na hora), o 2º
  // clique cancela de verdade. Navegador nenhum bloqueia isso, então
  // o botão sempre responde ao 1º clique — era o window.confirm que
  // ficava travado e não mostrava nada.
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  // Confirmação de limpar pedidos em dois passos, igual ao cancelamento:
  // o window.confirm travava (a janelinha aparecia e sumia sem apagar
  // nada) e nenhum teste automatizado consegue responder a ela, então
  // o 1º clique só arma a confirmação na própria página e o 2º apaga.
  const [confirmClear, setConfirmClear] = useState(false);
  // Confirmação de excluir café em dois passos, igual ao cancelamento
  // e ao limpar pedidos — sem window.confirm, que travava.
  const [confirmDeleteCoffeeId, setConfirmDeleteCoffeeId] = useState<number | null>(null);
  // Estado do botão "Atualizar" (recarrega pedidos, cafés e lista do
  // fornecedor sem recarregar a página).
  const [refreshing, setRefreshing] = useState(false);

  async function viewReceipt(orderId: number) {
    setReceiptLoading((r) => ({ ...r, [orderId]: true }));
    setReceiptErr((r) => ({ ...r, [orderId]: "" }));
    try {
      const r = await (await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "receipt", orderId }) })).json();
      const url = r.receipt?.blob_url || r.receipt?.data_base64;
      if (!url) { setReceiptErr((e) => ({ ...e, [orderId]: "Não consegui abrir o comprovante." })); return; }
      setReceipts((prev) => ({ ...prev, [orderId]: { url, filename: r.receipt?.filename || "comprovante", mime: r.receipt?.mime || "" } }));
    } catch {
      setReceiptErr((e) => ({ ...e, [orderId]: "Não consegui abrir o comprovante." }));
    } finally {
      setReceiptLoading((r) => ({ ...r, [orderId]: false }));
    }
  }

  function closeReceipt(orderId: number) {
    setReceipts((prev) => { const next = { ...prev }; delete next[orderId]; return next; });
    setReceiptErr((prev) => { const next = { ...prev }; delete next[orderId]; return next; });
  }

  async function load() {
    const res = await fetch("/api/admin/data", { cache: "no-store" });
    if (!res.ok) { setLogged(false); return; }
    const d = await res.json();
    setData(d); setLogged(true);
    setCoffeeRefresh((k) => k + 1);
    const display = d.round ?? d.rounds[0];
    setRoundLabel(display?.label || ""); setRoundDeadline(display?.deadline || "");
    setListEmail1(d.settings?.list_email_1 || ""); setListEmail2(d.settings?.list_email_2 || "");
  }
  useEffect(() => { load(); }, []);

  // Atualização leve: recarrega pedidos, cafés e lista do fornecedor
  // SEM tocar nos campos que o organizador pode estar digitando
  // (nome/prazo da rodada, doçura/acidez/corpo) e SEM remontar os
  // cards de café — é o que o botão "Atualizar" e a atualização
  // automática usam. Pedido feito na loja aparece no painel sozinho.
  async function refresh() {
    try {
      const res = await fetch("/api/admin/data", { cache: "no-store" });
      if (!res.ok) { setLogged(false); return; }
      const d = await res.json();
      setData(d);
    } catch {
      // Mantém na tela os dados que já estavam carregados.
    }
  }
  // O painel se atualiza sozinho: a cada 30 segundos e quando a aba
  // volta a ficar visível (ex.: organizador volta da loja). Só roda
  // com o painel aberto e logado.
  useEffect(() => {
    if (!logged) return;
    const tick = () => { if (document.visibilityState === "visible") { setRefreshing(true); refresh().finally(() => setRefreshing(false)); } };
    const id = setInterval(tick, 30000);
    const onVis = () => { if (!document.hidden) { setRefreshing(true); refresh().finally(() => setRefreshing(false)); } };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [logged]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (loggingIn) return;
    setLoggingIn(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
      if (!res.ok) { setErr("Senha incorreta. Tente de novo."); return; }
      load();
    } catch {
      setErr("Não consegui entrar. Tente de novo.");
    } finally {
      setLoggingIn(false);
    }
  }

  function copyText(text: string, key: string) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1500);
  }

  async function act(body: Record<string, unknown>, key?: string, progressLabel?: string) {
    // Trava de segurança: ações que precisam de rodada nunca mandam
    // roundId vazio — Number(undefined) vira NaN e o banco rejeita.
    if (["update-round", "set-round-status", "toggle-coffee", "send-lists-email"].includes(String(body.action)) && (body.roundId === undefined || body.roundId === null)) {
      setMsg("Não há rodada aberta. Crie uma nova rodada na aba “Rodada e preços”.");
      return;
    }
    // Sem duplo envio: se outra ação já está em andamento, ignora.
    if (key) {
      if (busyRef.current) return;
      busyRef.current = key;
      setBusyKey(key);
      setBusyLabel(progressLabel || "Carregando...");
    }
    try {
      const res = await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setMsg(d.error || "Não consegui fazer isso.");
      else if (d.email) {
        // Resultado do envio das listas por email (ao fechar a rodada
        // ou pelo botão manual): mostra na hora se foi ou o que falta.
        if (d.email.sent) setMsg(`Pronto! ✅ Listas enviadas por email para ${(d.email.to || []).join(", ")}.`);
        else if (d.email.reason === "no-key") setMsg("Pronto! ✅ (As listas NÃO foram enviadas por email: falta configurar a chave do Brevo no Vercel.)");
        else if (d.email.reason === "no-emails") setMsg("Pronto! ✅ (As listas NÃO foram enviadas por email: cadastre os emails na aba “Lista do fornecedor”.)");
        else setMsg(`Pronto! ✅ (As listas NÃO foram enviadas por email: ${d.email.error || "erro desconhecido"}.)`);
      }
      else setMsg("Pronto! ✅");
    } catch {
      setMsg("Não consegui fazer isso. Tente de novo.");
    } finally {
      if (key) { busyRef.current = null; setBusyKey(null); setBusyLabel(""); }
      load();
    }
  }

  async function clearOrders() {
    setClearing(true);
    setMsg("Limpando...");
    try {
      const res = await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "clear-orders" }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setMsg(d.error || "Não consegui limpar os pedidos.");
      else setMsg("Pronto! Todos os pedidos foram apagados. Começando do zero.");
    } catch {
      setMsg("Não consegui limpar os pedidos. Tente de novo.");
    } finally {
      setClearing(false);
      setConfirmClear(false);
      load();
    }
  }

  if (!logged) {
    return (
      <div>
        <h1>Painel do organizador</h1>
        <p>Só você entra aqui, com a senha do organizador.</p>
        <form onSubmit={login} className="card">
          <label>Senha do organizador</label>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Digite a senha" />
          <button disabled={loggingIn}>{loggingIn ? "Entrando..." : "Entrar no painel"}</button>
          {err && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{err}</p>}
        </form>
      </div>
    );
  }
  if (!data) return <p>Carregando o painel…</p>;

  // Rodada mostrada no cabeçalho e editada na aba "Rodada e preços":
  // a aberta, se houver; senão a mais recente (mesmo encerrada), para
  // o prazo não sumir quando a rodada fecha.
  const displayRound = data.round ?? data.rounds[0] ?? null;
  // Prazo vencido bloqueia pedido novo mesmo com a rodada "aberta" —
  // o painel mostra isso para não parecer que ainda está recebendo.
  // A data de hoje é a de Brasília, igual à regra do servidor.
  const todaySP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const displayDeadlinePassed = Boolean(displayRound?.deadline) && todaySP > String(displayRound?.deadline);
  const roundStatusText = !displayRound ? "nenhuma rodada ainda"
    : displayRound.status !== "open" ? "🔴 Pedidos encerrados"
    : displayDeadlinePassed ? "🔴 Prazo vencido — pedidos novos bloqueados"
    : "🟢 Recebendo pedidos agora";
  // Data defensiva: extrai YYYY-MM-DD primeiro e só então formata.
  // Se não for uma data válida, devolve null e a tela mostra
  // "Sem prazo definido" — o texto "Invalid Date" nunca aparece.
  const fmtDate = (d: string | null | undefined): string | null => {
    if (!d) return null;
    const m = String(d).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
    if (Number.isNaN(dt.getTime())) return null;
    if (dt.getFullYear() !== Number(m[1]) || dt.getMonth() + 1 !== Number(m[2]) || dt.getDate() !== Number(m[3])) return null;
    return dt.toLocaleDateString("pt-BR");
  };
  const unpaid = data.orders.filter((o) => o.status === "aguardando" || o.balance_due_cents > 0);
  const confirmed = data.orders.filter((o) => o.status === "confirmado");
  // Lista do fornecedor separada por moagem, para mandar para o
  // fornecedor sem misturar moído com em grãos.
  const supplierMoido = data.supplier.aggregated.filter((a) => a.variant === "moido");
  const supplierGraos = data.supplier.aggregated.filter((a) => a.variant === "graos");
  const supplierMoidoPacks = supplierMoido.reduce((s, a) => s + a.qty, 0);
  const supplierGraosPacks = supplierGraos.reduce((s, a) => s + a.qty, 0);

  return (
    <div>
      <h1>Painel do organizador</h1>
      <p>Rodada atual: <b>{displayRound?.label || "nenhuma"}</b> — {roundStatusText}{displayRound ? (displayRound.deadline ? ` • Prazo: ${fmtDate(displayRound.deadline)}` : " • Sem prazo definido") : ""}</p>
      {msg && <p><b>{msg}</b></p>}
      <div className="tabs">
        <button className={tab === "pedidos" ? "" : "secondary"} onClick={() => setTab("pedidos")}>Pedidos ({data.orders.length})</button>
        <button className={tab === "cafes" ? "" : "secondary"} onClick={() => setTab("cafes")}>Cafés</button>
        <button className={tab === "rodada" ? "" : "secondary"} onClick={() => setTab("rodada")}>Rodada e preços</button>
        <button className={tab === "fornecedor" ? "" : "secondary"} onClick={() => setTab("fornecedor")}>Lista do fornecedor</button>
        <button className={tab === "teste" ? "" : "secondary"} onClick={() => setTab("teste")}>Modo de teste</button>
        <button className="secondary" disabled={refreshing} onClick={() => { setRefreshing(true); refresh().finally(() => setRefreshing(false)); }}>{refreshing ? "Atualizando..." : "🔄 Atualizar"}</button>
      </div>
      <p className="muted">Os dados atualizam sozinhos a cada 30 segundos — ou toque em Atualizar para ver na hora os pedidos feitos na loja.</p>

      {tab === "pedidos" && (
        <div>
          <div className="card">
            <p className="muted">Mostrando só os pedidos desta rodada ({data.orders.length}). Pedidos de rodadas anteriores não aparecem aqui.</p>
          </div>
          <div className="card">
            <h2>Lembrete para o grupo</h2>
            <p>{unpaid.length ? `Falta pagar: ${unpaid.map((o) => o.name).join(", ")}` : "Todo mundo já pagou! 🎉"}</p>
            <pre>{data.reminder}</pre>
            <button className="secondary" onClick={() => copyText(data.reminder, "lembrete")}>{copiedKey === "lembrete" ? "Copiado!" : "Copiar lembrete"}</button>
          </div>
          {data.orders.map((o) => (
            <div className="card" key={o.id}>
              <h2 style={{ marginTop: 0 }}>#{o.round_number ?? o.id} — {o.name} — {o.status === "aguardando" ? "⏳ Aguardando pagamento" : o.status === "confirmado" ? "✅ Confirmado" : "❌ Cancelado"}</h2>
              <p>WhatsApp: {o.whatsapp}</p>
              {o.items.map((i) => <p key={`${i.coffee_id}-${i.variant}`}>{i.qty}x {i.coffee_name} — {i.variant === "moido" ? "moído" : "em grãos"}</p>)}
              <p>Total: <b>{brl(o.total_cents)}</b> <span className="muted">({breakdown(o.total_cents, data.settings.fee_cents)})</span> • Já pago: {brl(o.paid_cents)}{o.balance_due_cents > 0 && <> • <b style={{ color: "#b91c1c" }}>Falta {brl(o.balance_due_cents)} da diferença</b></>}{o.credit_cents > 0 && <> • <b>Devolver {brl(o.credit_cents)}</b></>}</p>
              {o.comment && <p>Comentário: {o.comment}</p>}
              {o.receipt_sent && (
                <div>
                  <p>📎 Comprovante enviado — <button className="secondary" disabled={receiptLoading[o.id]} onClick={() => viewReceipt(o.id)}>{receiptLoading[o.id] ? "Carregando comprovante..." : "Ver comprovante"}</button></p>
                  {receiptErr[o.id] && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{receiptErr[o.id]}</p>}
                  {receipts[o.id] && (
                    <div style={{ marginTop: 12 }}>
                      <p><button className="secondary" onClick={() => closeReceipt(o.id)}>✕ Fechar comprovante</button></p>
                      {receipts[o.id].mime.startsWith("image/") ? (
                        <img src={receipts[o.id].url} alt="Comprovante" style={{ maxWidth: "100%" }} />
                      ) : receipts[o.id].mime === "application/pdf" ? (
                        <iframe src={receipts[o.id].url} title="Comprovante" style={{ width: "100%", height: 500, border: "1px solid #ccc" }} />
                      ) : (
                        <embed src={receipts[o.id].url} type={receipts[o.id].mime || undefined} style={{ width: "100%", height: 500 }} />
                      )}
                      <p><a href={receipts[o.id].url} download={receipts[o.id].filename}>Baixar comprovante</a> {" "}<button className="secondary" onClick={() => closeReceipt(o.id)}>✕ Fechar comprovante</button></p>
                    </div>
                  )}
                </div>
              )}
              {o.status === "aguardando" && <button disabled={busyKey === `confirm-${o.id}`} onClick={() => act({ action: "confirm-order", orderId: o.id }, `confirm-${o.id}`, "Confirmando...")}>{busyKey === `confirm-${o.id}` ? busyLabel : "Confirmar pagamento"}</button>}{" "}
              {o.balance_due_cents > 0 && o.status === "confirmado" && <button disabled={busyKey === `confirm-diff-${o.id}`} onClick={() => act({ action: "confirm-difference", orderId: o.id }, `confirm-diff-${o.id}`, "Confirmando...")}>{busyKey === `confirm-diff-${o.id}` ? busyLabel : "Confirmar diferença"}</button>}{" "}
              {o.status !== "cancelado" && (
                confirmCancelId === o.id ? (
                  <>
                    <button className="danger" disabled={busyKey === `cancel-${o.id}`} onClick={() => { setConfirmCancelId(null); act({ action: "cancel-order", orderId: o.id }, `cancel-${o.id}`, "Cancelando..."); }}>{busyKey === `cancel-${o.id}` ? busyLabel : "Sim, cancelar este pedido"}</button>{" "}
                    <button className="secondary" disabled={busyKey === `cancel-${o.id}`} onClick={() => setConfirmCancelId(null)}>Não, manter pedido</button>
                  </>
                ) : (
                  <button className="danger" disabled={busyKey === `cancel-${o.id}`} onClick={() => setConfirmCancelId(o.id)}>Cancelar</button>
                )
              )}
            </div>
          ))}
          {data.orders.length === 0 && <p>Nenhum pedido ainda nesta rodada.</p>}
        </div>
      )}

      {tab === "cafes" && (
        <div>
          <p>Ligue ou desligue os cafés da rodada <b>{displayRound?.label || "—"}</b>. Café desligado some da loja.</p>
          {data.coffees.map((c) => (
            <div className="card" key={`${c.id}-${coffeeRefresh}`}>
              <h2 style={{ marginTop: 0 }}>{c.name} {c.active ? "🟢 na rodada" : "⚪ fora desta rodada"}</h2>
              {c.photo && <img src={c.photo} alt={`Rótulo do café ${c.name}`} style={{ maxWidth: "100%", borderRadius: 8 }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />}
              <p>{c.region} • {c.variety} • {c.notes}</p>
              {(c.sweetness || c.acidity || c.body) && <p>{[c.sweetness && `Doçura: ${c.sweetness}`, c.acidity && `Acidez: ${c.acidity}`, c.body && `Corpo: ${c.body}`].filter(Boolean).join(" • ")}</p>}
              <button disabled={!displayRound || busyKey === `toggle-${c.id}`} onClick={() => act({ action: "toggle-coffee", roundId: displayRound?.id, coffeeId: c.id, active: !c.active }, `toggle-${c.id}`, "Salvando...")}>{busyKey === `toggle-${c.id}` ? busyLabel : (c.active ? "Desligar nesta rodada" : "Ligar nesta rodada")}</button>
              {" "}
              {confirmDeleteCoffeeId === c.id ? (
                <>
                  <button className="danger" disabled={busyKey === `delete-${c.id}`} onClick={() => { setConfirmDeleteCoffeeId(null); act({ action: "delete-coffee", coffeeId: c.id }, `delete-${c.id}`, "Excluindo..."); }}>{busyKey === `delete-${c.id}` ? busyLabel : "Sim, excluir do catálogo"}</button>{" "}
                  <button className="secondary" disabled={busyKey === `delete-${c.id}`} onClick={() => setConfirmDeleteCoffeeId(null)}>Não, manter café</button>
                </>
              ) : (
                <button className="danger" disabled={busyKey === `delete-${c.id}`} onClick={() => setConfirmDeleteCoffeeId(c.id)}>Excluir do catálogo</button>
              )}
              {!displayRound && <p className="muted">Ainda não há nenhuma rodada. Crie uma na aba “Rodada e preços”.</p>}
              <div style={{ marginTop: 12 }}>
                <label>Doçura (opcional)</label><input defaultValue={c.sweetness} id={`sw-${c.id}`} />
                <label>Acidez (opcional)</label><input defaultValue={c.acidity} id={`ac-${c.id}`} />
                <label>Corpo (opcional)</label><input defaultValue={c.body} id={`bo-${c.id}`} />
                <button className="secondary" disabled={busyKey === `save-coffee-${c.id}`} onClick={() => { const el = (id: string) => (document.getElementById(id) as HTMLInputElement)?.value || ""; act({ action: "update-coffee", coffeeId: c.id, coffee: { name: c.name, region: c.region, variety: c.variety, notes: c.notes, sweetness: el(`sw-${c.id}`), acidity: el(`ac-${c.id}`), body: el(`bo-${c.id}`) } }, `save-coffee-${c.id}`, "Salvando..."); }}>{busyKey === `save-coffee-${c.id}` ? busyLabel : "Salvar doçura/acidez/corpo"}</button>
              </div>
            </div>
          ))}
          <div className="card">
            <h2>Cadastrar café novo</h2>
            <label>Nome *</label><input value={newCoffee.name} onChange={(e) => setNewCoffee({ ...newCoffee, name: e.target.value })} />
            <label>Região</label><input value={newCoffee.region} onChange={(e) => setNewCoffee({ ...newCoffee, region: e.target.value })} placeholder="Ex.: SUL/MG" />
            <label>Variedade</label><input value={newCoffee.variety} onChange={(e) => setNewCoffee({ ...newCoffee, variety: e.target.value })} placeholder="Ex.: Bourbon Amarelo" />
            <label>Notas de sabor</label><input value={newCoffee.notes} onChange={(e) => setNewCoffee({ ...newCoffee, notes: e.target.value })} placeholder="Ex.: chocolate / nozes" />
            <button disabled={busyKey === "add-coffee"} onClick={() => { if (!newCoffee.name.trim()) { setMsg("Escreva o nome do café."); return; } act({ action: "add-coffee", coffee: newCoffee }, "add-coffee", "Adicionando..."); setNewCoffee({ name: "", region: "", variety: "", notes: "" }); }}>{busyKey === "add-coffee" ? busyLabel : "Adicionar café"}</button>
          </div>
        </div>
      )}

      {tab === "rodada" && (
        <div>
          <div className="card">
            <h2>Rodada atual</h2>
            {!displayRound ? (
              <p><b>Não há rodada ainda. Crie uma nova rodada abaixo, no card “Começar o mês novo zerado”.</b></p>
            ) : (
              <>
                <p>Prazo atual: <b>{displayRound.deadline ? fmtDate(displayRound.deadline) : "Sem prazo definido"}</b> • {roundStatusText}</p>
                <label>Nome da rodada</label><input value={roundLabel} onChange={(e) => setRoundLabel(e.target.value)} placeholder="Ex.: Dezembro 2026" />
                <label>Prazo (data final para pedir)</label><input type="date" value={roundDeadline} onChange={(e) => setRoundDeadline(e.target.value)} />
                <button disabled={busyKey === "update-round"} onClick={() => act({ action: "update-round", roundId: displayRound.id, label: roundLabel, deadline: roundDeadline || null }, "update-round", "Salvando...")}>{busyKey === "update-round" ? busyLabel : "Salvar nome e prazo"}</button>
                <p style={{ marginTop: 16 }}>
                  {displayRound.status === "open"
                    ? <button className="danger" disabled={busyKey === "round-status"} onClick={() => act({ action: "set-round-status", roundId: displayRound.id, status: "closed" }, "round-status", "Encerrando...")}>{busyKey === "round-status" ? busyLabel : "Encerrar pedidos"}</button>
                    : <button disabled={busyKey === "round-status"} onClick={() => act({ action: "set-round-status", roundId: displayRound.id, status: "open" }, "round-status", "Reabrindo...")}>{busyKey === "round-status" ? busyLabel : "Reabrir pedidos"}</button>}
                </p>
                <p className="muted">Ao encerrar, a loja mostra “Pedidos encerrados” e bloqueia novos pedidos, mas os pedidos e a lista do fornecedor continuam visíveis aqui.</p>
              </>
            )}
          </div>
          <div className="card">
            <h2>Começar o mês novo zerado</h2>
            <p className="muted">Abrir rodada do mês seguinte</p>
            <label>Nome da nova rodada</label><input value={newRoundLabel} onChange={(e) => setNewRoundLabel(e.target.value)} placeholder="Ex.: Janeiro 2027" />
            <label>Prazo</label><input type="date" value={newRoundDeadline} onChange={(e) => setNewRoundDeadline(e.target.value)} />
            <button disabled={busyKey === "create-round"} onClick={() => act({ action: "create-round", label: newRoundLabel || "Nova rodada", deadline: newRoundDeadline || null }, "create-round", "Criando...")}>{busyKey === "create-round" ? busyLabel : "Criar nova rodada"}</button>
            <p className="muted">Cria uma nova rodada vazia (0 pedidos). Os pedidos da rodada anterior ficam guardados no histórico e NÃO entram na nova rodada nem na nova lista do fornecedor. Criar uma nova rodada encerra a atual e já liga todos os cafés do catálogo na nova.</p>
          </div>
          <div className="card">
            <h2>Limpar todos os pedidos antigos</h2>
            <p>Apaga TODOS os pedidos de TODAS as rodadas (inclusive cancelados) e começa do zero. Os cafés, os preços e a rodada atual continuam. Isso não pode ser desfeito.</p>
            {confirmClear ? (
              <>
                <button className="danger" disabled={clearing} onClick={clearOrders}>{clearing ? "Limpando..." : "Sim, apagar todos os pedidos"}</button>{" "}
                <button className="secondary" disabled={clearing} onClick={() => setConfirmClear(false)}>Não, manter pedidos</button>
              </>
            ) : (
              <button className="danger" disabled={clearing} onClick={() => setConfirmClear(true)}>Limpar todos os pedidos antigos</button>
            )}
          </div>
          <div className="card">
            <h2>Preços</h2>
            <p>Pacote de 500g: {brl(data.settings.pack_price_cents)} (referência: {brl(data.settings.list_price_cents)}) • Frete por pedido: {brl(data.settings.fee_cents)} • Pix: {data.settings.pix_key}</p>
            <p className="muted">Para mudar preços ou a chave Pix, edite as configurações no Vercel (variáveis de ambiente) ou peça ajuda ao Muse.</p>
          </div>
        </div>
      )}

      {tab === "fornecedor" && (
        <div>
        <div className="card">
          <h2>Lista do fornecedor — só pedidos confirmados ({confirmed.length})</h2>
          <p className="muted">Rodada: <b>{(data.viewRound ?? displayRound)?.label || "nenhuma"}</b> — só entram pedidos confirmados desta rodada. Pedidos cancelados e de rodadas anteriores não entram.</p>
          {supplierMoido.length > 0 && (
            <>
              <h3>Moído — {supplierMoidoPacks} pacote(s)</h3>
              {supplierMoido.map((a) => <p key={`${a.coffee}-${a.variant}`}>{a.qty}x {a.coffee} — moído (500g)</p>)}
            </>
          )}
          {supplierGraos.length > 0 && (
            <>
              <h3>Em grãos — {supplierGraosPacks} pacote(s)</h3>
              {supplierGraos.map((a) => <p key={`${a.coffee}-${a.variant}`}>{a.qty}x {a.coffee} — em grãos (500g)</p>)}
            </>
          )}
          <p><b>Total: {data.supplier.totalPacks} pacotes ({(data.supplier.totalPacks / 2).toLocaleString("pt-BR")} kg)</b></p>
          {confirmed.length > 0 && <p><b>Valores: {brl(data.supplier.totalCents - confirmed.length * data.settings.fee_cents)} de café + {brl(confirmed.length * data.settings.fee_cents)} de frete = {brl(data.supplier.totalCents)}</b> <span className="muted">(frete de {brl(data.settings.fee_cents)} uma vez só por pedido)</span></p>}
          <pre>{data.supplier.text}</pre>
          <button className="secondary" onClick={() => copyText(data.supplier.text, "lista")}>{copiedKey === "lista" ? "Copiado!" : "Copiar lista"}</button>
          <h2>Por pessoa</h2>
          {confirmed.map((o) => <p key={o.id}><b>{o.name}:</b> {o.items.map((i) => `${i.qty}x ${i.coffee_name} (${i.variant === "moido" ? "moído" : "grãos"})`).join(", ")} — {brl(o.total_cents)} ({breakdown(o.total_cents, data.settings.fee_cents)})</p>)}
        </div>
        <div className="card">
          <h2>Lista de entrega — só pedidos confirmados ({confirmed.length})</h2>
          <p className="muted">Uma linha por pessoa, pronta para copiar e colar na hora de entregar os cafés no trabalho.</p>
          <pre>{data.supplier.deliveryText}</pre>
          <button className="secondary" onClick={() => copyText(data.supplier.deliveryText, "entrega")}>{copiedKey === "entrega" ? "Copiado!" : "Copiar lista de entrega"}</button>
        </div>
        <div className="card">
          <h2>Enviar listas por email</h2>
          <p className="muted">Quando você encerrar a rodada, o site manda a lista do fornecedor e a lista de entrega por email para os endereços cadastrados aqui. Para funcionar, a chave do Brevo precisa estar configurada no Vercel (variável BREVO_API_KEY).</p>
          <label>Email 1</label><input value={listEmail1} onChange={(e) => setListEmail1(e.target.value)} placeholder="Ex.: voce@gmail.com" />
          <label>Email 2</label><input value={listEmail2} onChange={(e) => setListEmail2(e.target.value)} placeholder="Ex.: amigo@gmail.com" />
          <button disabled={busyKey === "save-emails"} onClick={() => act({ action: "update-settings", settings: { list_email_1: listEmail1, list_email_2: listEmail2 } }, "save-emails", "Salvando...")}>{busyKey === "save-emails" ? busyLabel : "Salvar emails"}</button>
          {" "}
          <button className="secondary" disabled={busyKey === "send-lists" || !(data.viewRound ?? displayRound)} onClick={() => act({ action: "send-lists-email", roundId: (data.viewRound ?? displayRound)?.id }, "send-lists", "Enviando...")}>{busyKey === "send-lists" ? busyLabel : "📧 Enviar listas por email agora"}</button>
        </div>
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
