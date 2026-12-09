// Camada de dados do Café Especial.
// - Com DATABASE_URL: usa Neon Postgres (produção no Vercel).
// - Sem DATABASE_URL: usa memória (só para testar local / build).
//   Os dados em memória somem quando o servidor reinicia — no Vercel,
//   sempre configure o DATABASE_URL.
import { neon } from "@neondatabase/serverless";
import { COFFEES, FEE_CENTS, LIST_PRICE_CENTS, PACK_PRICE_CENTS, PIX_KEY } from "./catalog";

export type Coffee = {
  id: number; name: string; region: string; variety: string; notes: string;
  sweetness: string; acidity: string; body: string;
  active_catalog: boolean; sort_order: number; active?: boolean;
};
export type Round = { id: number; label: string; deadline: string | null; status: string; created_at?: string };
export type OrderItem = { coffee_id: number; coffee_name?: string; variant: string; qty: number };
export type Order = {
  id: number; round_id: number; name: string; whatsapp: string;
  status: string; total_cents: number; paid_cents: number;
  balance_due_cents: number; credit_cents: number; receipt_sent: boolean;
  comment: string; created_at?: string; items: OrderItem[];
};
export type Settings = { pix_key: string; pack_price_cents: number; fee_cents: number; list_price_cents: number };

const useNeon = () => Boolean(process.env.DATABASE_URL);
const sql = () => neon(process.env.DATABASE_URL as string);

// ---------- proteção contra NaN ----------
// O Neon/Postgres rejeita NaN em coluna integer com
// "invalid input syntax for type integer: NaN". Todo número que
// chega do cliente, do JSON ou do banco passa por aqui antes de
// ir para uma coluna integer: se não for um número finito, vira
// o valor de segurança (ou erro claro em português), nunca NaN.
function finiteInt(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}
function validId(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && Math.trunc(n) > 0 ? Math.trunc(n) : null;
}
function requireId(value: unknown, what = "Identificador inválido."): number {
  const id = validId(value);
  if (id === null) throw new Error(what);
  return id;
}
function validItems(items: { coffee_id: number; variant: string; qty: number }[]): { coffee_id: number; variant: string; qty: number }[] {
  return (items || [])
    .map((i) => ({ coffee_id: validId(i?.coffee_id) ?? 0, variant: i?.variant === "graos" ? "graos" : "moido", qty: finiteInt(i?.qty, 0) }))
    .filter((i) => i.coffee_id > 0 && i.qty > 0);
}

// Monta pedidos completos a partir de 2 consultas em lote (pedidos +
// itens com nome do café), em vez de 1 consulta por pedido (N+1).
// A ordem dos pedidos é a mesma das linhas devolvidas.
function assembleOrders(orderRows: unknown[], itemRows: unknown[]): Order[] {
  const itemsByOrder = new Map<number, OrderItem[]>();
  for (const it of itemRows as unknown as (OrderItem & { order_id: number })[]) {
    const list = itemsByOrder.get(it.order_id) || [];
    list.push({ coffee_id: it.coffee_id, coffee_name: it.coffee_name, variant: it.variant, qty: it.qty });
    itemsByOrder.set(it.order_id, list);
  }
  return (orderRows as unknown as Order[]).map((o) => ({ ...o, items: itemsByOrder.get(o.id) || [] }));
}

// ---------- datas (prazo da rodada) ----------
// O Neon devolve a coluna DATE de jeitos diferentes conforme o driver:
// como string "2026-12-20", como ISO "2026-12-20T00:00:00.000Z" ou como
// objeto Date. O código antigo fazia String(v).slice(0, 10): com um Date
// isso dá "Sat Dec 20", e o painel mostrava "Invalid Date". Aqui a data
// sempre vira "YYYY-MM-DD" (ou null), nunca texto inválido.
export function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
      // Rejeita datas impossíveis (ex.: 2026-02-30, que o Date "corrige").
      if (Number.isNaN(dt.getTime())) return null;
      if (dt.getFullYear() !== Number(m[1]) || dt.getMonth() + 1 !== Number(m[2]) || dt.getDate() !== Number(m[3])) return null;
      return `${m[1]}-${m[2]}-${m[3]}`;
    }
    // Qualquer outro texto ("Sat Dec 20", etc.) é impublicável: o JS
    // "adivinha" um ano para datas parciais (ex.: vira 2001-12-20) e
    // mostraria um prazo errado. Melhor null -> "Sem prazo definido".
    return null;
  }
  return null;
}
// Prazo vindo do formulário (input type="date" já manda YYYY-MM-DD).
// Vazio/null -> null (sem prazo). Só aceita YYYY-MM-DD com data real;
// qualquer outra coisa é rejeitada com erro claro e NADA é gravado.
export function validateDeadline(deadline: string | null | undefined): string | null {
  if (deadline === null || deadline === undefined || deadline === "") return null;
  if (typeof deadline !== "string") throw new Error("Prazo inválido.");
  const m = deadline.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error("Prazo inválido.");
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  if (Number.isNaN(dt.getTime())) throw new Error("Prazo inválido.");
  if (dt.getFullYear() !== Number(m[1]) || dt.getMonth() + 1 !== Number(m[2]) || dt.getDate() !== Number(m[3])) throw new Error("Prazo inválido.");
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// ---------- memória (sem banco) ----------
type Mem = {
  seeded: boolean; settings: Settings;
  coffees: Coffee[]; rounds: Round[];
  roundCoffees: { round_id: number; coffee_id: number; active: boolean }[];
  orders: Order[]; receipts: { order_id: number; kind: string; filename: string; mime: string; blob_url: string | null; data_base64: string | null }[];
  nextCoffee: number; nextRound: number; nextOrder: number;
};
const mem: Mem = {
  seeded: false,
  settings: { pix_key: process.env.NEXT_PUBLIC_PIX_KEY || PIX_KEY, pack_price_cents: PACK_PRICE_CENTS, fee_cents: FEE_CENTS, list_price_cents: LIST_PRICE_CENTS },
  coffees: [], rounds: [], roundCoffees: [], orders: [], receipts: [],
  nextCoffee: 1, nextRound: 1, nextOrder: 1,
};

function memSeed() {
  if (mem.seeded) return;
  mem.seeded = true;
  mem.coffees = COFFEES.map((c, i) => ({ id: mem.nextCoffee++, name: c.name, region: c.region, variety: c.variety, notes: c.notes, sweetness: "", acidity: "", body: "", active_catalog: true, sort_order: i }));
  const round: Round = { id: mem.nextRound++, label: "Rodada atual", deadline: null, status: "open" };
  mem.rounds.push(round);
  mem.roundCoffees = mem.coffees.map((c) => ({ round_id: round.id, coffee_id: c.id, active: COFFEES[c.sort_order].activeInFirstRound }));
}

function memTotal(items: { qty: number }[]): number {
  const packs = items.reduce((s, i) => s + i.qty, 0);
  return packs <= 0 ? 0 : packs * mem.settings.pack_price_cents + mem.settings.fee_cents;
}
function memCoffeeName(id: number): string {
  return mem.coffees.find((c) => c.id === id)?.name || "";
}

// ---------- seed (Neon) ----------
// O DDL (CREATE TABLE) só precisa rodar uma vez por instância do
// servidor. Antes ele rodava 7 vezes a CADA requisição — e cada chamada
// ao Neon depois de um tempo parado ainda precisa "acordar" o banco.
// Depois da primeira vez que roda com sucesso, as chamadas seguintes
// não tocam no banco. Se falhar, a próxima chamada tenta de novo.
// O /api/seed e o schema.sql continuam como fallback manual.
let ddlDone = false;
let ddlPromise: Promise<void> | null = null;

async function runDdlAndSeed(): Promise<void> {
  const db = sql();
  await db`CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, pix_key TEXT NOT NULL DEFAULT 'tubascafe@gmail.com', pack_price_cents INTEGER NOT NULL DEFAULT 4725, fee_cents INTEGER NOT NULL DEFAULT 400, list_price_cents INTEGER NOT NULL DEFAULT 5299)`;
  await db`CREATE TABLE IF NOT EXISTS coffees (id SERIAL PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL DEFAULT '', variety TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', sweetness TEXT NOT NULL DEFAULT '', acidity TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', active_catalog BOOLEAN NOT NULL DEFAULT TRUE, sort_order INTEGER NOT NULL DEFAULT 0)`;
  await db`CREATE TABLE IF NOT EXISTS rounds (id SERIAL PRIMARY KEY, label TEXT NOT NULL, deadline DATE, status TEXT NOT NULL DEFAULT 'open', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await db`CREATE TABLE IF NOT EXISTS round_coffees (round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE, coffee_id INTEGER NOT NULL REFERENCES coffees(id) ON DELETE CASCADE, active BOOLEAN NOT NULL DEFAULT TRUE, PRIMARY KEY (round_id, coffee_id))`;
  await db`CREATE TABLE IF NOT EXISTS orders (id SERIAL PRIMARY KEY, round_id INTEGER NOT NULL REFERENCES rounds(id), name TEXT NOT NULL, whatsapp TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'aguardando', total_cents INTEGER NOT NULL DEFAULT 0, paid_cents INTEGER NOT NULL DEFAULT 0, balance_due_cents INTEGER NOT NULL DEFAULT 0, credit_cents INTEGER NOT NULL DEFAULT 0, receipt_sent BOOLEAN NOT NULL DEFAULT FALSE, comment TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await db`CREATE TABLE IF NOT EXISTS order_items (order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, coffee_id INTEGER NOT NULL REFERENCES coffees(id), variant TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (order_id, coffee_id, variant))`;
  await db`CREATE TABLE IF NOT EXISTS receipts (id SERIAL PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, kind TEXT NOT NULL DEFAULT 'pagamento', filename TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT '', blob_url TEXT, data_base64 TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  const existing = await db`SELECT COUNT(*)::int AS n FROM coffees`;
  if (existing[0].n === 0) {
    await db`INSERT INTO settings (id, pix_key, pack_price_cents, fee_cents, list_price_cents) VALUES (1, ${process.env.NEXT_PUBLIC_PIX_KEY || PIX_KEY}, ${PACK_PRICE_CENTS}, ${FEE_CENTS}, ${LIST_PRICE_CENTS}) ON CONFLICT (id) DO NOTHING`;
    // Os 9 cafés são independentes: insere em paralelo, não um por vez.
    await Promise.all(COFFEES.map((c, i) =>
      db`INSERT INTO coffees (name, region, variety, notes, sweetness, acidity, body, active_catalog, sort_order) VALUES (${c.name}, ${c.region}, ${c.variety}, ${c.notes}, '', '', '', TRUE, ${i}) RETURNING id`
    ));
    const rounds = await db`SELECT COUNT(*)::int AS n FROM rounds`;
    if (rounds[0].n === 0) {
      const r = await db`INSERT INTO rounds (label, deadline, status) VALUES ('Rodada atual', NULL, 'open') RETURNING id`;
      const rid = r[0].id as number;
      const all = await db`SELECT id, sort_order FROM coffees ORDER BY sort_order`;
      await Promise.all((all as unknown as { id: number; sort_order: number }[]).map((row) => {
        const active = COFFEES[row.sort_order as number]?.activeInFirstRound ?? true;
        return db`INSERT INTO round_coffees (round_id, coffee_id, active) VALUES (${rid}, ${row.id}, ${active})`;
      }));
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!useNeon()) { memSeed(); return; }
  if (ddlDone) return;
  if (!ddlPromise) {
    ddlPromise = runDdlAndSeed()
      .then(() => { ddlDone = true; })
      .catch((e) => { ddlPromise = null; throw e; });
  }
  return ddlPromise;
}

export async function getSettings(): Promise<Settings> {
  await ensureSeeded();
  if (!useNeon()) return { ...mem.settings, pack_price_cents: finiteInt(mem.settings.pack_price_cents, PACK_PRICE_CENTS), fee_cents: finiteInt(mem.settings.fee_cents, FEE_CENTS), list_price_cents: finiteInt(mem.settings.list_price_cents, LIST_PRICE_CENTS) };
  const db = sql();
  const rows = await db`SELECT pix_key, pack_price_cents, fee_cents, list_price_cents FROM settings WHERE id = 1`;
  if (!rows[0]) return { pix_key: PIX_KEY, pack_price_cents: PACK_PRICE_CENTS, fee_cents: FEE_CENTS, list_price_cents: LIST_PRICE_CENTS };
  const r = rows[0] as unknown as Record<string, unknown>;
  // Higieniza: se algum valor vier nulo, inválido ou NaN do banco,
  // usa o padrão do catálogo em vez de devolver NaN para o pedido.
  return {
    pix_key: typeof r.pix_key === "string" && r.pix_key ? r.pix_key : PIX_KEY,
    pack_price_cents: finiteInt(r.pack_price_cents, PACK_PRICE_CENTS),
    fee_cents: finiteInt(r.fee_cents, FEE_CENTS),
    list_price_cents: finiteInt(r.list_price_cents, LIST_PRICE_CENTS),
  };
}

export async function getOpenRound(): Promise<Round | null> {
  await ensureSeeded();
  if (!useNeon()) return mem.rounds.find((r) => r.status === "open") || null;
  const db = sql();
  const rows = await db`SELECT id, label, deadline, status FROM rounds WHERE status = 'open' ORDER BY id DESC LIMIT 1`;
  if (!rows[0]) return null;
  return { ...rows[0], deadline: normalizeDate(rows[0].deadline) } as Round;
}

export async function getShop() {
  await ensureSeeded();
  // Configurações e rodada aberta são independentes: busca em paralelo.
  const [settings, round] = await Promise.all([getSettings(), getOpenRound()]);
  let coffees: Coffee[] = [];
  let allRounds: Round[] = [];
  if (!useNeon()) {
    allRounds = [...mem.rounds].sort((a, b) => b.id - a.id);
    const rid = round?.id;
    coffees = mem.coffees.filter((c) => c.active_catalog).map((c) => ({ ...c, active: mem.roundCoffees.find((rc) => rc.round_id === rid && rc.coffee_id === c.id)?.active ?? true }));
  } else {
    const db = sql();
    // Rodadas + cafés + ativos da rodada em 3 consultas paralelas, e
    // os ativos vêm numa ÚNICA consulta (antes era 1 SELECT por café).
    const [rrows, crows, rcRows] = await Promise.all([
      db`SELECT id, label, deadline, status FROM rounds ORDER BY id DESC`,
      db`SELECT id, name, region, variety, notes, sweetness, acidity, body, active_catalog, sort_order FROM coffees WHERE active_catalog = TRUE ORDER BY sort_order`,
      round
        ? db`SELECT coffee_id, active FROM round_coffees WHERE round_id = ${round.id}`
        : Promise.resolve([] as unknown[]),
    ]);
    allRounds = (rrows as unknown as Record<string, unknown>[]).map((r) => ({ id: r.id as number, label: r.label as string, deadline: normalizeDate(r.deadline), status: r.status as string }));
    const activeByCoffee = new Map((rcRows as unknown as { coffee_id: number; active: boolean }[]).map((rc) => [rc.coffee_id, Boolean(rc.active)]));
    coffees = (crows as unknown as Coffee[]).map((c) => ({ ...c, active: round ? (activeByCoffee.get(c.id) ?? true) : true }));
  }
  return { settings, round, coffees, rounds: allRounds };
}

export async function createOrder(input: { name: string; whatsapp: string; comment?: string; items: { coffee_id: number; variant: string; qty: number }[] }): Promise<Order> {
  await ensureSeeded();
  const [round, settings] = await Promise.all([getOpenRound(), getSettings()]);
  if (!round) throw new Error("Não há uma rodada aberta no momento.");
  if (round.deadline && new Date(round.deadline + "T23:59:59") < new Date()) throw new Error("O prazo desta rodada já passou.");
  const items = validItems(input.items);
  if (items.length === 0) throw new Error("Escolha pelo menos 1 pacote de café.");
  const packs = items.reduce((s, i) => s + i.qty, 0);
  const total = packs * settings.pack_price_cents + settings.fee_cents;
  if (!Number.isFinite(total) || total <= 0) throw new Error("Valor do pedido inválido.");
  if (!useNeon()) {
    const order: Order = { id: mem.nextOrder++, round_id: round.id, name: input.name, whatsapp: input.whatsapp, status: "aguardando", total_cents: total, paid_cents: 0, balance_due_cents: total, credit_cents: 0, receipt_sent: false, comment: input.comment || "", items: items.map((i) => ({ ...i, coffee_name: memCoffeeName(i.coffee_id) })) };
    mem.orders.push(order);
    return order;
  }
  const db = sql();
  const rows = await db`INSERT INTO orders (round_id, name, whatsapp, status, total_cents, paid_cents, balance_due_cents, credit_cents, receipt_sent, comment) VALUES (${round.id}, ${input.name}, ${input.whatsapp}, 'aguardando', ${total}, 0, ${total}, 0, FALSE, ${input.comment || ""}) RETURNING id`;
  const id = rows[0].id as number;
  await Promise.all(items.map((it) => db`INSERT INTO order_items (order_id, coffee_id, variant, qty) VALUES (${id}, ${it.coffee_id}, ${it.variant}, ${it.qty})`));
  return (await getOrder(id)) as Order;
}

export async function getOrder(id: number): Promise<Order | null> {
  const safeId = validId(id);
  if (safeId === null) return null;
  id = safeId;
  await ensureSeeded();
  if (!useNeon()) return mem.orders.find((o) => o.id === id) || null;
  const db = sql();
  // Pedido e itens são independentes: busca em paralelo, não em sequência.
  const [rows, items] = await Promise.all([
    db`SELECT * FROM orders WHERE id = ${id}`,
    db`SELECT oi.coffee_id, oi.variant, oi.qty, c.name AS coffee_name FROM order_items oi JOIN coffees c ON c.id = oi.coffee_id WHERE oi.order_id = ${id}`,
  ]);
  if (!rows[0]) return null;
  return { ...(rows[0] as unknown as Order), items: items as unknown as OrderItem[] };
}

export async function getOrdersByWhatsApp(whatsapp: string): Promise<Order[]> {
  await ensureSeeded();
  const clean = whatsapp.replace(/\D/g, "");
  if (!useNeon()) {
    return mem.orders.filter((o) => o.whatsapp.replace(/\D/g, "") === clean).sort((a, b) => b.id - a.id);
  }
  const db = sql();
  // 2 consultas em lote em paralelo (pedidos + todos os itens deles),
  // em vez de 1 getOrder() por pedido.
  const [rows, items] = await Promise.all([
    db`SELECT * FROM orders WHERE regexp_replace(whatsapp, '[^0-9]', '', 'g') = ${clean} ORDER BY id DESC`,
    db`SELECT oi.order_id, oi.coffee_id, oi.variant, oi.qty, c.name AS coffee_name FROM order_items oi JOIN coffees c ON c.id = oi.coffee_id WHERE oi.order_id IN (SELECT id FROM orders WHERE regexp_replace(whatsapp, '[^0-9]', '', 'g') = ${clean})`,
  ]);
  return assembleOrders(rows as unknown[], items as unknown[]);
}

export async function editOrder(id: number, itemsInput: { coffee_id: number; variant: string; qty: number }[]): Promise<Order> {
  id = requireId(id, "Pedido inválido.");
  await ensureSeeded();
  const order = await getOrder(id);
  if (!order) throw new Error("Pedido não encontrado.");
  if (order.status === "cancelado") throw new Error("Pedido cancelado não pode ser editado.");
  const [round, settings] = await Promise.all([getOpenRound(), getSettings()]);
  if (!round || round.id !== order.round_id) throw new Error("A rodada deste pedido já foi encerrada.");
  if (round.deadline && new Date(round.deadline + "T23:59:59") < new Date()) throw new Error("O prazo desta rodada já passou.");
  const items = validItems(itemsInput);
  if (items.length === 0) throw new Error("Escolha pelo menos 1 pacote de café.");
  const packs = items.reduce((s, i) => s + i.qty, 0);
  const newTotal = packs * settings.pack_price_cents + settings.fee_cents;
  if (!Number.isFinite(newTotal) || newTotal <= 0) throw new Error("Valor do pedido inválido.");
  // A taxa de R$ 4,00 é uma só por pedido: o novo total já inclui a taxa
  // uma única vez, então a diferença é só o café a mais (ou a menos).
  const paid = finiteInt(order.paid_cents, 0);
  const diff = newTotal - paid;
  if (!Number.isFinite(diff)) throw new Error("Valor do pedido inválido.");
  const balance = diff > 0 ? diff : 0;
  const credit = diff < 0 ? -diff : 0;
  if (!useNeon()) {
    order.items = items.map((i) => ({ ...i, coffee_name: memCoffeeName(i.coffee_id) }));
    order.total_cents = newTotal;
    order.balance_due_cents = balance;
    order.credit_cents = credit;
    order.receipt_sent = balance > 0 ? false : order.receipt_sent;
    return order;
  }
  const db = sql();
  await db`DELETE FROM order_items WHERE order_id = ${id}`;
  await Promise.all(items.map((it) => db`INSERT INTO order_items (order_id, coffee_id, variant, qty) VALUES (${id}, ${it.coffee_id}, ${it.variant}, ${it.qty})`));
  await db`UPDATE orders SET total_cents = ${newTotal}, balance_due_cents = ${balance}, credit_cents = ${credit}, receipt_sent = ${balance > 0 ? false : order.receipt_sent} WHERE id = ${id}`;
  return (await getOrder(id)) as Order;
}

export async function setOrderStatus(id: number, status: "confirmado" | "cancelado" | "aguardando"): Promise<Order | null> {
  const safeId = validId(id);
  if (safeId === null) return null;
  id = safeId;
  await ensureSeeded();
  if (!useNeon()) {
    const o = mem.orders.find((x) => x.id === id);
    if (!o) return null;
    o.status = status;
    if (status === "confirmado") { o.paid_cents = Math.max(0, finiteInt(o.total_cents, 0) - finiteInt(o.credit_cents, 0)); o.balance_due_cents = 0; }
    if (status === "cancelado") { o.balance_due_cents = 0; }
    return o;
  }
  const db = sql();
  const o = await getOrder(id);
  if (!o) return null;
  if (status === "confirmado") {
    const paid = Math.max(0, finiteInt(o.total_cents, 0) - finiteInt(o.credit_cents, 0));
    await db`UPDATE orders SET status = 'confirmado', paid_cents = ${paid}, balance_due_cents = 0 WHERE id = ${id}`;
  } else if (status === "cancelado") {
    await db`UPDATE orders SET status = 'cancelado', balance_due_cents = 0 WHERE id = ${id}`;
  } else {
    await db`UPDATE orders SET status = 'aguardando' WHERE id = ${id}`;
  }
  return getOrder(id);
}

export async function confirmDifference(id: number): Promise<Order | null> {
  const safeId = validId(id);
  if (safeId === null) return null;
  id = safeId;
  await ensureSeeded();
  if (!useNeon()) {
    const o = mem.orders.find((x) => x.id === id);
    if (!o) return null;
    o.paid_cents = finiteInt(o.total_cents, 0);
    o.balance_due_cents = 0; o.credit_cents = 0; o.status = "confirmado";
    return o;
  }
  const db = sql();
  const o = await getOrder(id);
  if (!o) return null;
  await db`UPDATE orders SET paid_cents = ${finiteInt(o.total_cents, 0)}, balance_due_cents = 0, credit_cents = 0, status = 'confirmado' WHERE id = ${id}`;
  return getOrder(id);
}

export async function getAdminData(requestedRoundId?: number | null) {
  await ensureSeeded();
  const shop = await getShop();
  // Rodada em exibição: a pedida, se existir; senão a aberta; senão a
  // mais recente. Os pedidos mostrados são SÓ dessa rodada — pedidos de
  // rodadas anteriores ficam guardados no histórico, nunca somem, mas
  // não aparecem aqui nem entram na nova rodada.
  const requested = validId(requestedRoundId);
  const viewRoundId = requested !== null && shop.rounds.some((r) => r.id === requested)
    ? requested
    : shop.round?.id ?? shop.rounds[0]?.id ?? null;
  const viewRound = shop.rounds.find((r) => r.id === viewRoundId) ?? shop.round ?? null;
  let orders: Order[] = [];
  if (viewRoundId !== null) {
    if (!useNeon()) {
      orders = mem.orders.filter((o) => o.round_id === viewRoundId).sort((a, b) => b.id - a.id);
    } else {
      const db = sql();
      // 2 consultas em lote em paralelo, em vez de 1 getOrder() por pedido.
      const [rows, items] = await Promise.all([
        db`SELECT * FROM orders WHERE round_id = ${viewRoundId} ORDER BY id DESC`,
        db`SELECT oi.order_id, oi.coffee_id, oi.variant, oi.qty, c.name AS coffee_name FROM order_items oi JOIN coffees c ON c.id = oi.coffee_id WHERE oi.order_id IN (SELECT id FROM orders WHERE round_id = ${viewRoundId})`,
      ]);
      orders = assembleOrders(rows as unknown[], items as unknown[]);
    }
  }
  return { ...shop, orders, viewRoundId, viewRound };
}

// Apaga TODOS os pedidos de TODAS as rodadas (e os comprovantes e itens
// deles) e começa do zero. NÃO apaga cafés, rodadas, round_coffees nem
// configurações/preços. Devolve quantos pedidos foram apagados.
export async function clearAllOrders(): Promise<number> {
  await ensureSeeded();
  if (!useNeon()) {
    const n = mem.orders.length;
    mem.orders = [];
    mem.receipts = [];
    return n;
  }
  const db = sql();
  const counted = await db`SELECT COUNT(*)::int AS n FROM orders`;
  const n = finiteInt((counted[0] as unknown as Record<string, unknown>)?.n, 0);
  await db`DELETE FROM receipts`;
  await db`DELETE FROM order_items`;
  await db`DELETE FROM orders`;
  return n;
}

export async function getSupplier(roundId: number) {
  const safeRoundId = validId(roundId);
  if (safeRoundId === null) return { aggregated: [], perPerson: [], totalPacks: 0, totalCents: 0, text: "" };
  roundId = safeRoundId;
  await ensureSeeded();
  const settingsPromise = getSettings();
  const orders = !useNeon()
    ? mem.orders.filter((o) => o.round_id === roundId && o.status === "confirmado")
    : await (async () => {
        const db = sql();
        // 2 consultas em lote em paralelo, em vez de 1 getOrder() por pedido.
        const [rows, items] = await Promise.all([
          db`SELECT * FROM orders WHERE round_id = ${roundId} AND status = 'confirmado' ORDER BY id`,
          db`SELECT oi.order_id, oi.coffee_id, oi.variant, oi.qty, c.name AS coffee_name FROM order_items oi JOIN coffees c ON c.id = oi.coffee_id WHERE oi.order_id IN (SELECT id FROM orders WHERE round_id = ${roundId} AND status = 'confirmado')`,
        ]);
        return assembleOrders(rows as unknown[], items as unknown[]);
      })();
  const byCoffee = new Map<string, { coffee: string; variant: string; qty: number }>();
  let totalPacks = 0; let totalCents = 0;
  for (const o of orders) {
    totalCents += finiteInt(o.total_cents, 0);
    for (const it of o.items) {
      totalPacks += finiteInt(it.qty, 0);
      const key = `${it.coffee_name || "?"}|${it.variant}`;
      const cur = byCoffee.get(key) || { coffee: it.coffee_name || "?", variant: it.variant, qty: 0 };
      cur.qty += it.qty; byCoffee.set(key, cur);
    }
  }
  const aggregated = [...byCoffee.values()].sort((a, b) => a.coffee.localeCompare(b.coffee, "pt-BR") || a.variant.localeCompare(b.variant, "pt-BR"));
  const lines = aggregated.map((a) => `${a.qty}x ${a.coffee} — ${a.variant === "moido" ? "moído" : "em grãos"} (500g)`);
  const settings = await settingsPromise;
  const money = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const feeTotal = orders.length * settings.fee_cents;
  const textLines = ["LISTA DO FORNECEDOR — Café Especial", ...lines, "", `Total: ${totalPacks} pacotes (${(totalPacks / 2).toLocaleString("pt-BR")} kg) — ${orders.length} pedidos confirmados`];
  if (orders.length > 0) textLines.push(`Valores: ${money(totalCents - feeTotal)} de café + ${money(feeTotal)} de frete = ${money(totalCents)} (frete de ${money(settings.fee_cents)} uma vez só por pedido)`);
  const text = textLines.join("\n");
  return { aggregated, perPerson: orders, totalPacks, totalCents, text };
}

// ---------- admin: cafés e rodadas ----------
export async function toggleRoundCoffee(roundId: number, coffeeId: number, active: boolean) {
  const rid = requireId(roundId, "Rodada inválida.");
  const cid = requireId(coffeeId, "Café inválido.");
  await ensureSeeded();
  if (!useNeon()) {
    const rc = mem.roundCoffees.find((r) => r.round_id === rid && r.coffee_id === cid);
    if (rc) rc.active = active; else mem.roundCoffees.push({ round_id: rid, coffee_id: cid, active });
    return;
  }
  const db = sql();
  await db`INSERT INTO round_coffees (round_id, coffee_id, active) VALUES (${rid}, ${cid}, ${active}) ON CONFLICT (round_id, coffee_id) DO UPDATE SET active = ${active}`;
}

export async function addCoffee(data: { name: string; region?: string; variety?: string; notes?: string; sweetness?: string; acidity?: string; body?: string }): Promise<Coffee> {
  await ensureSeeded();
  if (!useNeon()) {
    const c: Coffee = { id: mem.nextCoffee++, name: data.name, region: data.region || "", variety: data.variety || "", notes: data.notes || "", sweetness: data.sweetness || "", acidity: data.acidity || "", body: data.body || "", active_catalog: true, sort_order: mem.coffees.length };
    mem.coffees.push(c);
    const open = mem.rounds.find((r) => r.status === "open");
    if (open) mem.roundCoffees.push({ round_id: open.id, coffee_id: c.id, active: true });
    return c;
  }
  const db = sql();
  const max = await db`SELECT COALESCE(MAX(sort_order), -1)::int AS m FROM coffees`;
  const nextSort = finiteInt(max[0]?.m, -1) + 1;
  const rows = await db`INSERT INTO coffees (name, region, variety, notes, sweetness, acidity, body, active_catalog, sort_order) VALUES (${data.name}, ${data.region || ""}, ${data.variety || ""}, ${data.notes || ""}, ${data.sweetness || ""}, ${data.acidity || ""}, ${data.body || ""}, TRUE, ${nextSort}) RETURNING *`;
  const c = rows[0] as unknown as Coffee;
  const open = await getOpenRound();
  if (open) await db`INSERT INTO round_coffees (round_id, coffee_id, active) VALUES (${open.id}, ${c.id}, TRUE) ON CONFLICT DO NOTHING`;
  return c;
}

export async function updateCoffee(id: number, data: Partial<Coffee>) {
  id = requireId(id, "Café inválido.");
  await ensureSeeded();
  if (!useNeon()) {
    const c = mem.coffees.find((x) => x.id === id);
    if (c) Object.assign(c, data);
    return c || null;
  }
  const db = sql();
  const rows = await db`UPDATE coffees SET name = ${data.name ?? ""}, region = ${data.region ?? ""}, variety = ${data.variety ?? ""}, notes = ${data.notes ?? ""}, sweetness = ${data.sweetness ?? ""}, acidity = ${data.acidity ?? ""}, body = ${data.body ?? ""} WHERE id = ${id} RETURNING *`;
  // Nome vazio não deve apagar: se o painel mandou só parte, o update acima
  // usa os valores enviados; o painel sempre envia todos os campos.
  return (rows[0] as unknown as Coffee) || null;
}

export async function setCoffeeCatalog(id: number, active: boolean) {
  id = requireId(id, "Café inválido.");
  await ensureSeeded();
  if (!useNeon()) { const c = mem.coffees.find((x) => x.id === id); if (c) c.active_catalog = active; return; }
  const db = sql();
  await db`UPDATE coffees SET active_catalog = ${active} WHERE id = ${id}`;
}

export async function updateRound(id: number, label: string, deadline: string | null) {
  id = requireId(id, "Rodada inválida.");
  const cleanDeadline = validateDeadline(deadline);
  await ensureSeeded();
  if (!useNeon()) { const r = mem.rounds.find((x) => x.id === id); if (r) { r.label = label; r.deadline = cleanDeadline; } return r || null; }
  const db = sql();
  const rows = await db`UPDATE rounds SET label = ${label}, deadline = ${cleanDeadline} WHERE id = ${id} RETURNING id, label, deadline, status`;
  if (!rows[0]) return null;
  return { ...rows[0], deadline: normalizeDate((rows[0] as unknown as Record<string, unknown>).deadline) } as unknown as Round;
}

export async function setRoundStatus(id: number, status: "open" | "closed") {
  id = requireId(id, "Rodada inválida.");
  await ensureSeeded();
  if (!useNeon()) { const r = mem.rounds.find((x) => x.id === id); if (r) r.status = status; return r || null; }
  const db = sql();
  await db`UPDATE rounds SET status = ${status} WHERE id = ${id}`;
  return { id, status };
}

export async function createRound(label: string, deadline: string | null): Promise<Round> {
  const cleanDeadline = validateDeadline(deadline);
  await ensureSeeded();
  if (!useNeon()) {
    for (const r of mem.rounds) if (r.status === "open") r.status = "closed";
    const round: Round = { id: mem.nextRound++, label, deadline: cleanDeadline, status: "open" };
    mem.rounds.push(round);
    mem.roundCoffees.push(...mem.coffees.filter((c) => c.active_catalog).map((c) => ({ round_id: round.id, coffee_id: c.id, active: true })));
    return round;
  }
  const db = sql();
  await db`UPDATE rounds SET status = 'closed' WHERE status = 'open'`;
  const rows = await db`INSERT INTO rounds (label, deadline, status) VALUES (${label}, ${cleanDeadline}, 'open') RETURNING id, label, deadline, status`;
  const round = { ...rows[0], deadline: normalizeDate((rows[0] as unknown as Record<string, unknown>).deadline) } as unknown as Round;
  const coffees = await db`SELECT id FROM coffees WHERE active_catalog = TRUE`;
  await Promise.all((coffees as unknown as { id: number }[]).map((c) => db`INSERT INTO round_coffees (round_id, coffee_id, active) VALUES (${round.id}, ${c.id}, TRUE)`));
  return round;
}

export async function updateSettings(data: Partial<Settings>) {
  await ensureSeeded();
  const cur = await getSettings();
  // Ignora valores não finitos (NaN, nulo, texto): mantém o valor atual
  // em vez de gravar NaN no banco — era isso que quebrava os pedidos.
  const next: Settings = {
    pix_key: typeof data.pix_key === "string" && data.pix_key.trim() ? data.pix_key.trim() : cur.pix_key,
    pack_price_cents: data.pack_price_cents === undefined ? cur.pack_price_cents : finiteInt(data.pack_price_cents, cur.pack_price_cents),
    fee_cents: data.fee_cents === undefined ? cur.fee_cents : finiteInt(data.fee_cents, cur.fee_cents),
    list_price_cents: data.list_price_cents === undefined ? cur.list_price_cents : finiteInt(data.list_price_cents, cur.list_price_cents),
  };
  if (!useNeon()) { mem.settings = next; return mem.settings; }
  const db = sql();
  await db`UPDATE settings SET pix_key = ${next.pix_key}, pack_price_cents = ${next.pack_price_cents}, fee_cents = ${next.fee_cents}, list_price_cents = ${next.list_price_cents} WHERE id = 1`;
  return next;
}

export async function saveReceipt(orderId: number, kind: string, filename: string, mime: string, blobUrl: string | null, dataBase64: string | null) {
  orderId = requireId(orderId, "Pedido inválido.");
  await ensureSeeded();
  if (!useNeon()) {
    mem.receipts.push({ order_id: orderId, kind, filename, mime, blob_url: blobUrl, data_base64: dataBase64 });
    const o = mem.orders.find((x) => x.id === orderId);
    if (o) o.receipt_sent = true;
    return;
  }
  const db = sql();
  await db`INSERT INTO receipts (order_id, kind, filename, mime, blob_url, data_base64) VALUES (${orderId}, ${kind}, ${filename}, ${mime}, ${blobUrl}, ${dataBase64})`;
  await db`UPDATE orders SET receipt_sent = TRUE WHERE id = ${orderId}`;
}

export async function getReceipt(orderId: number) {
  const safeId = validId(orderId);
  if (safeId === null) return null;
  orderId = safeId;
  await ensureSeeded();
  if (!useNeon()) return mem.receipts.filter((r) => r.order_id === orderId).slice(-1)[0] || null;
  const db = sql();
  const rows = await db`SELECT * FROM receipts WHERE order_id = ${orderId} ORDER BY id DESC LIMIT 1`;
  return rows[0] || null;
}

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "cafe123";
}
