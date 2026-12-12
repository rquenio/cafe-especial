"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

type Coffee = { id: number; name: string; region: string; variety: string; notes: string; sweetness: string; acidity: string; body: string; active: boolean; photo?: string | null };
type Shop = { settings: { pix_key: string; pack_price_cents: number; fee_cents: number; list_price_cents: number }; round: { id: number; label: string; deadline: string | null; status: string } | null; coffees: Coffee[]; preview?: boolean };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Data defensiva: só formata se for YYYY-MM-DD válido; senão devolve
// null e a linha do prazo nem aparece — "Invalid Date" nunca é exibido.
const fmtDate = (d: string | null | undefined): string | null => {
  if (!d) return null;
  const m = String(d).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getFullYear() !== Number(m[1]) || dt.getMonth() + 1 !== Number(m[2]) || dt.getDate() !== Number(m[3])) return null;
  return dt.toLocaleDateString("pt-BR");
};
// Detalhamento do total: subtotal do café + frete (uma vez só por pedido) = total.
const breakdown = (total: number, fee: number) => total > 0 ? `${brl(total - fee)} + ${brl(fee)} de frete = ${brl(total)}` : "";

function ShopInner() {
  const params = useSearchParams();
  const preview = params.get("preview") === "1";
  const [shop, setShop] = useState<Shop | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [comment, setComment] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [done, setDone] = useState<{ id: number; total: number; roundNumber?: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [receiptSent, setReceiptSent] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [receiptInputKey, setReceiptInputKey] = useState(0);
  const [pixCopied, setPixCopied] = useState(false);

  function copyPix() {
    navigator.clipboard?.writeText(shop?.settings.pix_key || "");
    setPixCopied(true);
    setTimeout(() => setPixCopied(false), 1500);
  }

  useEffect(() => {
    fetch(`/api/shop${preview ? "?preview=1" : ""}`, { cache: "no-store" }).then((r) => r.json()).then(setShop).catch(() => setErr("Não consegui carregar a loja. Tente recarregar a página."));
  }, [preview]);

  const packs = useMemo(() => Object.values(qty).reduce((s, q) => s + q, 0), [qty]);
  const total = packs > 0 && shop ? packs * shop.settings.pack_price_cents + shop.settings.fee_cents : 0;

  function setQ(coffeeId: number, variant: string, v: number) {
    setQty((q) => ({ ...q, [`${coffeeId}-${variant}`]: Math.max(0, Math.min(10, v)) }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop?.round) return;
    if (!name.trim() || !whatsapp.trim()) { setErr("Escreva seu nome e seu WhatsApp."); return; }
    if (packs === 0) { setErr("Escolha pelo menos 1 pacote de café."); return; }
    setErr("");
    if (preview) {
      // Modo de teste: nada é salvo.
      setDone({ id: 0, total });
      return;
    }
    setSending(true);
    const items = Object.entries(qty).filter(([, q]) => q > 0).map(([k, q]) => { const [coffee_id, variant] = k.split("-"); return { coffee_id: Number(coffee_id), variant, qty: q }; });
    const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, whatsapp, comment, items }) });
    const data = await res.json();
    setSending(false);
    if (!res.ok) { setErr(data.error || "Não consegui enviar o pedido."); return; }
    setDone({ id: data.order.id, total: data.order.total_cents, roundNumber: data.order.round_number });
  }

  async function uploadReceipt(orderId: number, kind: string) {
    if (!receiptFile || receiptUploading) return;
    setReceiptUploading(true);
    setReceiptError("");
    try {
      const fd = new FormData();
      fd.append("file", receiptFile); fd.append("kind", kind);
      const res = await fetch(`/api/orders/${orderId}/receipt`, { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReceiptError(data.error ? `❌ Não consegui enviar o comprovante. Tente de novo. Motivo: ${data.error}` : "❌ Não consegui enviar o comprovante. Tente de novo.");
        return;
      }
      setReceiptSent(true);
      setReceiptFile(null);
      setReceiptInputKey((k) => k + 1);
    } catch {
      setReceiptError("❌ Não consegui enviar o comprovante. Tente de novo.");
    } finally {
      setReceiptUploading(false);
    }
  }

  if (!shop) return <p>Carregando a loja…</p>;

  if (done && shop) {
    return (
      <div>
        {preview && <div className="testbanner">MODO DE TESTE — nada aqui é salvo</div>}
        <h1>{done.roundNumber ? `Pedido #${done.roundNumber} enviado! ✅` : "Pedido enviado! ✅"}</h1>
        <div className="warning">⚠️ Sem pagar, o pedido NÃO vale.<br />Pague o Pix e envie o comprovante abaixo.</div>
        <div className="card">
          <p className="big">Seu total: <b>{brl(done.total)}</b></p>
          <p>{breakdown(done.total, shop.settings.fee_cents)} <span className="muted">(o frete de R$ 4,00 é uma vez só por pedido)</span></p>
          <p>Chave Pix: <b>{shop.settings.pix_key}</b> (PicPay)</p>
          <div className="pixbox">
            <b>Copia e cola do Pix:</b><br />{shop.settings.pix_key}
            <br /><button className="secondary" type="button" onClick={copyPix}>{pixCopied ? "Copiado!" : "Copiar chave Pix"}</button>
          </div>
          {!preview && done.id > 0 && (
            <div style={{ marginTop: 16 }}>
              {receiptSent ? (
                <p style={{ color: "#15803d", fontWeight: 700 }}>✅ Comprovante enviado! Aguarde a confirmação do organizador.</p>
              ) : (
                <>
                  <label>Enviar comprovante (imagem ou PDF)</label>
                  <input key={receiptInputKey} type="file" accept="image/*,application/pdf" onChange={(e) => { setReceiptError(""); setReceiptFile(e.target.files?.[0] || null); }} />
                  {receiptFile && <p>Arquivo escolhido: <b>{receiptFile.name}</b></p>}
                  <button type="button" disabled={!receiptFile || receiptUploading} onClick={() => uploadReceipt(done.id, "pagamento")}>{receiptUploading ? "Enviando comprovante..." : "Enviar comprovante"}</button>
                  {receiptUploading && <p><b>Enviando comprovante...</b></p>}
                  {receiptError && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{receiptError}</p>}
                </>
              )}
            </div>
          )}
          {preview && <p className="muted">No modo de teste o comprovante não é enviado de verdade.</p>}
          <p><a href="/meu-pedido">Acompanhar meu pedido →</a></p>
        </div>
      </div>
    );
  }

  // Prazo vencido também encerra a loja na tela: antes o formulário
  // continuava aparecendo e a pessoa só descobria ao enviar o pedido.
  // A data de hoje é a de Brasília, igual à regra do servidor
  // (prazo vale até 23:59 de Brasília). No modo de teste o formulário
  // continua disponível para testar o fluxo completo.
  const todaySP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const deadlinePassed = !preview && Boolean(shop.round?.deadline) && todaySP > String(shop.round?.deadline);
  const closed = !shop.round || shop.round.status !== "open" || deadlinePassed;
  return (
    <div>
      {preview && <div className="testbanner">MODO DE TESTE — nada aqui é salvo</div>}
      <section className="hero">
        <h1>☕ Café Especial</h1>
        <p>Pedido coletivo de café, uma vez por mês, entre amigos do trabalho.</p>
        {shop.round && (
          <span className="round-pill">
            Rodada {shop.round.label}
            {shop.round.deadline && fmtDate(shop.round.deadline) && <> · pedidos até {fmtDate(shop.round.deadline)} às 23:59</>}
          </span>
        )}
      </section>
      <div className="steps">
        <div className="step"><span className="num">1</span><p>Escolha seus cafés abaixo</p></div>
        <div className="step"><span className="num">2</span><p>Pague no Pix (chave: {shop.settings.pix_key})</p></div>
        <div className="step"><span className="num">3</span><p>Envie o comprovante aqui no site</p></div>
      </div>
      <div className="warning">⚠️ ATENÇÃO: o pedido só vale depois do pagamento.<br />Sem pagar, o pedido NÃO vale.</div>
      <p className="notice">
        Preço: <b>{brl(shop.settings.pack_price_cents)}</b> por pacote de 500g (preço de referência: {brl(shop.settings.list_price_cents)}).<br />
        💡 <b>Quanto mais café a turma pedir junta, mais barato sai pra todo mundo.</b><br />
        Frete de R$ 4,00 por pedido, uma vez só, para ir buscar os cafés. Os cafés são entregues em mãos, no trabalho.
      </p>
      {closed ? (
        <div className="card"><h2>Pedidos encerrados</h2><p>{deadlinePassed && shop.round?.status === "open" ? `O prazo desta rodada já passou${shop.round.deadline && fmtDate(shop.round.deadline) ? ` (era ${fmtDate(shop.round.deadline)})` : ""}. Aguarde a próxima rodada do mês que vem. 🙂` : "Esta rodada já foi encerrada. Aguarde a próxima rodada do mês que vem. 🙂"}</p></div>
      ) : (
        <form onSubmit={submit}>
          <h2>Escolha seus cafés</h2>
          <div className="coffee-grid">
            {shop.coffees.filter((c) => c.active).map((c) => (
              <article className="coffee" key={c.id}>
                {c.photo && <img src={c.photo} alt={`Rótulo do café ${c.name}`} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />}
                <div className="coffee-body">
                  <div className="coffee-head"><h3>{c.name}</h3><span className="price">{brl(shop.settings.pack_price_cents)}</span></div>
                  <p className="origin">{c.region}{c.variety ? ` • ${c.variety}` : ""} • pacote 500g</p>
                  {c.notes && (
                    <div className="pills">
                      {c.notes.split("/").map((n) => n.trim()).filter(Boolean).map((n) => <span className="pill" key={n}>{n}</span>)}
                    </div>
                  )}
                  <div className="steppers">
                    {(["moido", "graos"] as const).map((v) => (
                      <div className="stepper" key={v}>
                        <span className="stepper-label">{v === "moido" ? "Moído" : "Em grãos"}</span>
                        <div className="controls">
                          <button type="button" aria-label={`Tirar um pacote ${v === "moido" ? "moído" : "em grãos"} de ${c.name}`} onClick={() => setQ(c.id, v, (qty[`${c.id}-${v}`] || 0) - 1)}>−</button>
                          <span>{qty[`${c.id}-${v}`] || 0}</span>
                          <button type="button" aria-label={`Adicionar um pacote ${v === "moido" ? "moído" : "em grãos"} de ${c.name}`} onClick={() => setQ(c.id, v, (qty[`${c.id}-${v}`] || 0) + 1)}>+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
          <h2>Seus dados</h2>
          <div className="card">
            <label>Seu nome *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Silva" />
            <label>Seu WhatsApp *</label>
            <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="Ex.: (21) 99999-9999" />
            <label>Algum comentário? (opcional)</label>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Ex.: deixe um recado aqui" />
          </div>
          {err && <p style={{ color: "#b91c1c", fontWeight: 700 }}>{err}</p>}
          <div className="totalbar">
            <div>{packs} pacote(s)<div className="total">{brl(total)}</div><small>{packs > 0 ? breakdown(total, shop.settings.fee_cents) : "Frete de R$ 4,00 uma vez só por pedido"}</small></div>
            <button type="submit" disabled={sending || packs === 0}>{sending ? "Enviando…" : "Fechar pedido (ainda não confirma)"}</button>
          </div>
          <p className="muted">Ao fechar, você vai para a tela de pagamento. O pedido só é confirmado depois que o organizador confirmar seu Pix.</p>
        </form>
      )}
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<p>Carregando a loja…</p>}>
      <ShopInner />
    </Suspense>
  );
}
