import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const monthStr = z.string().regex(/^\d{4}-\d{2}$/);
const money = z.number().int().min(0).max(100000000);

const person = z.object({
  name: z.string().max(60),
  incomeCents: money,
});
const transaction = z.object({
  id: z.string().min(1).max(60),
  kind: z.enum(["receita", "despesa", "acerto"]),
  description: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40),
  amountCents: z.number().int().positive().max(100000000),
  date: dateStr,
  paidBy: z.enum(["A", "B"]),
  scope: z.enum(["casal", "pessoal"]),
  method: z.string().trim().min(1).max(40),
  installmentsTotal: z.number().int().min(1).max(60),
  installmentsPaid: z.number().int().min(0).max(60),
  groupId: z.string().max(60).nullable(),
  billId: z.string().max(60).nullable(),
});
const bill = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(40),
  amountCents: z.number().int().positive().max(100000000),
  dueDay: z.number().int().min(1).max(31),
  paidBy: z.enum(["A", "B"]),
  scope: z.enum(["casal", "pessoal"]),
  method: z.string().trim().min(1).max(40),
  active: z.boolean(),
  lastPaidMonth: monthStr.nullable(),
});
const budget = z.object({
  category: z.string().trim().min(1).max(40),
  limitCents: money,
});
const deposit = z.object({
  id: z.string().min(1).max(60),
  amountCents: z.number().int().positive().max(100000000),
  date: dateStr,
  by: z.enum(["A", "B"]),
});
const goal = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  targetCents: z.number().int().positive().max(100000000),
  savedCents: money,
  monthlyCents: money,
  deposits: z.array(deposit).max(200),
});

export const stateSchema = z.object({
  settings: z.object({
    personA: person,
    personB: person,
    city: z.string().max(80),
    theme: z.string().max(30),
    publicBaseUrl: z.string().max(500),
    splitMode: z.enum(["50", "proporcional", "personalizado"]),
    customPctA: z.number().int().min(0).max(100),
  }),
  transactions: z.array(transaction).max(3000),
  bills: z.array(bill).max(100),
  budgets: z.array(budget).max(30),
  goals: z.array(goal).max(50),
});
export type AppState = z.infer<typeof stateSchema>;
type Tx = z.infer<typeof transaction>;

function demoState(): AppState {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), today = now.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const monthKey = (offset: number) => {
    const d = new Date(y, m + offset, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };
  // Dia do mês (0 = atual, -1 = anterior); no mês atual, nunca no futuro.
  const day = (offset: number, d: number) => {
    const base = new Date(y, m + offset, 1);
    const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const dd = Math.min(d, last, offset === 0 ? today : last);
    return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(dd)}`;
  };
  let seq = 0;
  const tx = (p: Partial<Tx> & Pick<Tx, "kind" | "description" | "category" | "amountCents" | "date" | "paidBy">): Tx => ({
    id: `t${++seq}`,
    scope: "casal",
    method: "Pix",
    installmentsTotal: 1,
    installmentsPaid: 1,
    groupId: null,
    billId: null,
    ...p,
  });

  const bills: AppState["bills"] = [
    { id: "b-aluguel", name: "Aluguel", category: "Moradia", amountCents: 165000, dueDay: 10, paidBy: "A", scope: "casal", method: "Transferência", active: true, lastPaidMonth: null },
    { id: "b-condominio", name: "Condomínio", category: "Moradia", amountCents: 42000, dueDay: 10, paidBy: "B", scope: "casal", method: "Boleto", active: true, lastPaidMonth: null },
    { id: "b-luz", name: "Conta de luz", category: "Contas da casa", amountCents: 18742, dueDay: 8, paidBy: "B", scope: "casal", method: "Boleto", active: true, lastPaidMonth: null },
    { id: "b-agua", name: "Conta de água", category: "Contas da casa", amountCents: 9640, dueDay: 18, paidBy: "A", scope: "casal", method: "Boleto", active: true, lastPaidMonth: null },
    { id: "b-internet", name: "Internet fibra", category: "Assinaturas", amountCents: 11990, dueDay: 15, paidBy: "A", scope: "casal", method: "Cartão de crédito", active: true, lastPaidMonth: null },
    { id: "b-saude", name: "Plano de saúde do casal", category: "Saúde", amountCents: 58900, dueDay: 20, paidBy: "B", scope: "casal", method: "Boleto", active: true, lastPaidMonth: null },
    { id: "b-academia", name: "Academia (os dois)", category: "Saúde", amountCents: 19800, dueDay: 6, paidBy: "A", scope: "casal", method: "Cartão de crédito", active: true, lastPaidMonth: null },
    { id: "b-streaming", name: "Streaming e música", category: "Assinaturas", amountCents: 5490, dueDay: 22, paidBy: "B", scope: "casal", method: "Cartão de crédito", active: true, lastPaidMonth: null },
  ];

  const transactions: Tx[] = [
    // Receitas do mês atual
    tx({ kind: "receita", description: "Salário da Marina", category: "Salário", amountCents: 520000, date: day(0, 5), paidBy: "A", method: "Transferência" }),
    tx({ kind: "receita", description: "Salário do Rafael", category: "Salário", amountCents: 380000, date: day(0, 5), paidBy: "B", method: "Transferência" }),
    tx({ kind: "receita", description: "Freelance de design", category: "Freelance", amountCents: 65000, date: day(0, 12), paidBy: "A", scope: "pessoal" }),
    // Despesas do mês atual
    tx({ kind: "despesa", description: "Mercado da semana", category: "Mercado", amountCents: 48630, date: day(0, 3), paidBy: "B", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Combustível", category: "Transporte", amountCents: 22000, date: day(0, 4), paidBy: "B", method: "Cartão de débito" }),
    tx({ kind: "despesa", description: "Farmácia", category: "Saúde", amountCents: 12470, date: day(0, 6), paidBy: "A" }),
    tx({ kind: "despesa", description: "Uber para o centro", category: "Transporte", amountCents: 3850, date: day(0, 7), paidBy: "A" }),
    tx({ kind: "despesa", description: "Feira e hortifrúti", category: "Mercado", amountCents: 21340, date: day(0, 9), paidBy: "A" }),
    tx({ kind: "despesa", description: "Ração e banho do Thor", category: "Pets", amountCents: 18990, date: day(0, 9), paidBy: "B" }),
    tx({ kind: "despesa", description: "Jantar de sexta", category: "Restaurantes", amountCents: 16800, date: day(0, 11), paidBy: "B", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Geladeira nova", category: "Compras", amountCents: 18990, date: day(0, 12), paidBy: "A", method: "Cartão de crédito", installmentsTotal: 10, installmentsPaid: 4, groupId: "g-geladeira" }),
    tx({ kind: "despesa", description: "Delivery de pizza", category: "Restaurantes", amountCents: 8990, date: day(0, 13), paidBy: "A" }),
    tx({ kind: "despesa", description: "Cinema", category: "Lazer", amountCents: 6400, date: day(0, 14), paidBy: "B" }),
    tx({ kind: "despesa", description: "Curso online da Marina", category: "Educação", amountCents: 14900, date: day(0, 16), paidBy: "A", scope: "pessoal", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Tênis do Rafael", category: "Compras", amountCents: 9997, date: day(0, 17), paidBy: "B", scope: "pessoal", method: "Cartão de crédito", installmentsTotal: 3, installmentsPaid: 1, groupId: "g-tenis" }),
    tx({ kind: "despesa", description: "Mercado atacadão", category: "Mercado", amountCents: 51275, date: day(0, 19), paidBy: "B", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Presente da mãe da Marina", category: "Compras", amountCents: 15000, date: day(0, 21), paidBy: "A" }),
    tx({ kind: "despesa", description: "Revisão do carro", category: "Transporte", amountCents: 45000, date: day(0, 23), paidBy: "B" }),
    // Mês anterior (para a comparação)
    tx({ kind: "receita", description: "Salário da Marina", category: "Salário", amountCents: 520000, date: day(-1, 5), paidBy: "A", method: "Transferência" }),
    tx({ kind: "receita", description: "Salário do Rafael", category: "Salário", amountCents: 380000, date: day(-1, 5), paidBy: "B", method: "Transferência" }),
    tx({ kind: "despesa", description: "Aluguel", category: "Moradia", amountCents: 165000, date: day(-1, 10), paidBy: "A", method: "Transferência", billId: "b-aluguel" }),
    tx({ kind: "despesa", description: "Condomínio", category: "Moradia", amountCents: 42000, date: day(-1, 10), paidBy: "B", method: "Boleto", billId: "b-condominio" }),
    tx({ kind: "despesa", description: "Mercado da semana", category: "Mercado", amountCents: 45210, date: day(-1, 4), paidBy: "A", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Mercado atacadão", category: "Mercado", amountCents: 48990, date: day(-1, 18), paidBy: "B", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Conta de luz", category: "Contas da casa", amountCents: 17230, date: day(-1, 8), paidBy: "B", method: "Boleto", billId: "b-luz" }),
    tx({ kind: "despesa", description: "Internet fibra", category: "Assinaturas", amountCents: 11990, date: day(-1, 15), paidBy: "A", method: "Cartão de crédito", billId: "b-internet" }),
    tx({ kind: "despesa", description: "Combustível", category: "Transporte", amountCents: 19800, date: day(-1, 9), paidBy: "B", method: "Cartão de débito" }),
    tx({ kind: "despesa", description: "Jantar de aniversário", category: "Restaurantes", amountCents: 22400, date: day(-1, 14), paidBy: "A", method: "Cartão de crédito" }),
    tx({ kind: "despesa", description: "Show no parque", category: "Lazer", amountCents: 12000, date: day(-1, 21), paidBy: "B" }),
    tx({ kind: "despesa", description: "Geladeira nova", category: "Compras", amountCents: 18990, date: day(-1, 12), paidBy: "A", method: "Cartão de crédito", installmentsTotal: 10, installmentsPaid: 3, groupId: "g-geladeira" }),
    tx({ kind: "despesa", description: "Conta de água", category: "Contas da casa", amountCents: 9120, date: day(-1, 18), paidBy: "A", method: "Boleto", billId: "b-agua" }),
    tx({ kind: "despesa", description: "Plano de saúde do casal", category: "Saúde", amountCents: 58900, date: day(-1, 20), paidBy: "B", method: "Boleto", billId: "b-saude" }),
    tx({ kind: "despesa", description: "Academia (os dois)", category: "Saúde", amountCents: 19800, date: day(-1, 6), paidBy: "A", method: "Cartão de crédito", billId: "b-academia" }),
    tx({ kind: "despesa", description: "Streaming e música", category: "Assinaturas", amountCents: 5490, date: day(-1, 22), paidBy: "B", method: "Cartão de crédito", billId: "b-streaming" }),
    tx({ kind: "despesa", description: "Farmácia", category: "Saúde", amountCents: 9870, date: day(-1, 16), paidBy: "B" }),
    tx({ kind: "despesa", description: "Ração do Thor", category: "Pets", amountCents: 17490, date: day(-1, 9), paidBy: "A" }),
    tx({ kind: "despesa", description: "Feira e hortifrúti", category: "Mercado", amountCents: 19870, date: day(-1, 23), paidBy: "B" }),
    tx({ kind: "despesa", description: "Delivery de hambúrguer", category: "Restaurantes", amountCents: 7490, date: day(-1, 25), paidBy: "A" }),
    tx({ kind: "acerto", description: "Acerto do mês", category: "Acerto", amountCents: 31240, date: day(-1, 28), paidBy: "B", method: "Pix" }),
  ];

  // Contas fixas já vencidas neste mês entram como pagas, com lançamento.
  for (const b of bills) {
    if (b.dueDay <= today) {
      b.lastPaidMonth = monthKey(0);
      transactions.push(tx({
        kind: "despesa", description: b.name, category: b.category,
        amountCents: b.amountCents, date: day(0, b.dueDay), paidBy: b.paidBy,
        scope: b.scope, method: b.method, billId: b.id,
      }));
    }
  }

  return {
    settings: {
      personA: { name: "Marina", incomeCents: 520000 },
      personB: { name: "Rafael", incomeCents: 380000 },
      city: "Montes Claros",
      theme: "petroleo",
      publicBaseUrl: "",
      splitMode: "proporcional",
      customPctA: 60,
    },
    transactions,
    bills,
    budgets: [
      { category: "Mercado", limitCents: 140000 },
      { category: "Restaurantes", limitCents: 40000 },
      { category: "Transporte", limitCents: 60000 },
      { category: "Compras", limitCents: 50000 },
      { category: "Lazer", limitCents: 30000 },
    ],
    goals: [
      {
        id: "meta-reserva", name: "Reserva de emergência", targetCents: 2000000, savedCents: 735000, monthlyCents: 60000,
        deposits: [
          { id: "d1", amountCents: 30000, date: day(0, 6), by: "A" },
          { id: "d2", amountCents: 30000, date: day(0, 6), by: "B" },
          { id: "d3", amountCents: 60000, date: day(-1, 6), by: "A" },
        ],
      },
      {
        id: "meta-viagem", name: "Viagem para Porto Seguro", targetCents: 650000, savedCents: 210000, monthlyCents: 40000,
        deposits: [
          { id: "d4", amountCents: 20000, date: day(0, 7), by: "B" },
          { id: "d5", amountCents: 20000, date: day(-1, 7), by: "A" },
        ],
      },
      {
        id: "meta-carro", name: "Trocar o carro", targetCents: 2500000, savedCents: 480000, monthlyCents: 50000,
        deposits: [{ id: "d6", amountCents: 50000, date: day(-1, 8), by: "B" }],
      },
      {
        id: "meta-aniversario", name: "Aniversário de casamento", targetCents: 120000, savedCents: 120000, monthlyCents: 0,
        deposits: [{ id: "d7", amountCents: 30000, date: day(-1, 15), by: "A" }],
      },
    ],
  };
}

async function readState(ctx: Ctx): Promise<AppState | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.appState).where(eq(schema.appState.id, 1));
  const row = rows[0];
  if (!row) return null;
  const parsed = stateSchema.safeParse(JSON.parse(row.stateJson));
  return parsed.success ? parsed.data : null;
}
async function writeState(ctx: Ctx, state: AppState) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.appState).where(eq(schema.appState.id, 1));
  if (existing[0]) await db.update(schema.appState).set({ stateJson: JSON.stringify(state), updatedAt: new Date() }).where(eq(schema.appState.id, 1));
  else await db.insert(schema.appState).values({ id: 1, stateJson: JSON.stringify(state) });
  ctx.invalidateQueries();
}

export const Actions = {
  getState: defineAction({
    description: "Lê o estado salvo dos gastos do casal (pessoas, lançamentos, contas, orçamentos, metas e personalização).",
    request: z.object({}),
    response: z.object({ state: stateSchema.nullable() }),
    async handler(ctx) { return { state: await readState(ctx) }; },
  }),
  saveState: defineAction({
    description: "Salva o estado completo dos gastos do casal após qualquer edição.",
    request: z.object({ state: stateSchema }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) { await writeState(ctx, args.state); return { ok: true }; },
  }),
  restoreDemo: defineAction({
    description: "Restaura os dados fictícios de demonstração, substituindo o estado atual.",
    request: z.object({}),
    response: z.object({ state: stateSchema }),
    async handler(ctx) { const s = demoState(); await writeState(ctx, s); return { state: s }; },
  }),
  seedDemo: defineAction({
    description: "Semeia a demonstração apenas se ainda não houver dados salvos.",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx) {
      if (await readState(ctx)) return { seeded: false };
      await writeState(ctx, demoState());
      return { seeded: true };
    },
  }),
} satisfies ActionsModule;
