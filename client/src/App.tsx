import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Home, Receipt, CalendarClock, Target, SlidersHorizontal, Plus, Search, Pencil, Trash2, X, Check,
  ChevronLeft, ChevronRight, Copy, MessageCircle, Link2, RotateCcw, AlertTriangle, Wallet,
  ArrowRightLeft, PiggyBank, ShoppingCart, Car, HeartPulse, UtensilsCrossed, ShoppingBag,
  GraduationCap, PawPrint, Repeat, Lightbulb, PartyPopper, Briefcase, Laptop, Tag, TrendingUp,
  CircleDollarSign, Scale, BellRing, PartyPopper as Confetti, type LucideIcon,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = NonNullable<ApiResponse<typeof api, "getState">["state"]>;
type Tx = State["transactions"][number];
type Bill = State["bills"][number];
type Goal = State["goals"][number];
type Who = "A" | "B";
type Tab = "inicio" | "lancamentos" | "contas" | "metas" | "personalizar";

const THEMES: Record<string, { label: string; accent: string }> = {
  petroleo: { label: "Verde-petróleo", accent: "#0f766e" },
  coral: { label: "Coral", accent: "#e4572e" },
  ameixa: { label: "Ameixa", accent: "#7e22ce" },
  oceano: { label: "Oceano", accent: "#0369a1" },
  mostarda: { label: "Mostarda", accent: "#a16207" },
  rosa: { label: "Rosa chá", accent: "#be185d" },
};

const EXPENSE_CATS: { name: string; icon: LucideIcon; color: string }[] = [
  { name: "Moradia", icon: Home, color: "#0f766e" },
  { name: "Mercado", icon: ShoppingCart, color: "#65a30d" },
  { name: "Transporte", icon: Car, color: "#0369a1" },
  { name: "Contas da casa", icon: Lightbulb, color: "#d97706" },
  { name: "Saúde", icon: HeartPulse, color: "#dc2626" },
  { name: "Lazer", icon: PartyPopper, color: "#9333ea" },
  { name: "Restaurantes", icon: UtensilsCrossed, color: "#e4572e" },
  { name: "Compras", icon: ShoppingBag, color: "#be185d" },
  { name: "Educação", icon: GraduationCap, color: "#4f46e5" },
  { name: "Pets", icon: PawPrint, color: "#b45309" },
  { name: "Assinaturas", icon: Repeat, color: "#0891b2" },
  { name: "Outros", icon: CircleDollarSign, color: "#64748b" },
];
const INCOME_CATS: { name: string; icon: LucideIcon; color: string }[] = [
  { name: "Salário", icon: Briefcase, color: "#0f766e" },
  { name: "Freelance", icon: Laptop, color: "#0369a1" },
  { name: "Vendas", icon: Tag, color: "#65a30d" },
  { name: "Rendimentos", icon: TrendingUp, color: "#9333ea" },
  { name: "Outros", icon: CircleDollarSign, color: "#64748b" },
];
const METHODS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto", "Transferência"];

const uid = () => Math.random().toString(36).slice(2, 10);
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const centsToInput = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function parseMoney(s: string): number | null {
  const t = s.replace(/[R$\s]/g, "");
  if (!t) return null;
  const normalized = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const v = Number(normalized);
  if (Number.isNaN(v) || v < 0) return null;
  return Math.round(v * 100);
}
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove(); return ok;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const currentMonthKey = () => todayStr().slice(0, 7);
function addMonths(key: string, n: number): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function monthLabel(key: string): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function monthShort(key: string): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}
function fmtDate(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
}
const pname = (state: State, who: Who) =>
  (who === "A" ? state.settings.personA.name : state.settings.personB.name).trim() || (who === "A" ? "Pessoa 1" : "Pessoa 2");
const catMeta = (name: string) =>
  EXPENSE_CATS.find((c) => c.name === name) ?? INCOME_CATS.find((c) => c.name === name) ??
  { name, icon: CircleDollarSign, color: "#64748b" };

function splitPctA(state: State): number {
  const s = state.settings;
  if (s.splitMode === "50") return 0.5;
  if (s.splitMode === "personalizado") return s.customPctA / 100;
  const total = s.personA.incomeCents + s.personB.incomeCents;
  return total > 0 ? s.personA.incomeCents / total : 0.5;
}

type Stats = {
  entrou: number; saiu: number; saldo: number;
  paidA: number; paidB: number;
  shared: number; sharedPaidA: number; sharedPaidB: number;
  byCategory: { name: string; total: number }[];
  settlements: Tx[];
};
function monthStats(state: State, key: string): Stats {
  const txs = state.transactions.filter((t) => t.date.startsWith(key));
  const entrou = txs.filter((t) => t.kind === "receita").reduce((a, t) => a + t.amountCents, 0);
  const despesas = txs.filter((t) => t.kind === "despesa");
  const saiu = despesas.reduce((a, t) => a + t.amountCents, 0);
  const sharedTxs = despesas.filter((t) => t.scope === "casal");
  const catMap = new Map<string, number>();
  for (const t of despesas) catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amountCents);
  return {
    entrou, saiu, saldo: entrou - saiu,
    paidA: despesas.filter((t) => t.paidBy === "A").reduce((a, t) => a + t.amountCents, 0),
    paidB: despesas.filter((t) => t.paidBy === "B").reduce((a, t) => a + t.amountCents, 0),
    shared: sharedTxs.reduce((a, t) => a + t.amountCents, 0),
    sharedPaidA: sharedTxs.filter((t) => t.paidBy === "A").reduce((a, t) => a + t.amountCents, 0),
    sharedPaidB: sharedTxs.filter((t) => t.paidBy === "B").reduce((a, t) => a + t.amountCents, 0),
    byCategory: [...catMap.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    settlements: txs.filter((t) => t.kind === "acerto").sort((a, b) => b.date.localeCompare(a.date)),
  };
}
function settlement(state: State, key: string) {
  const st = monthStats(state, key);
  const pctA = splitPctA(state);
  const shareA = Math.round(st.shared * pctA);
  const shareB = st.shared - shareA;
  // Positivo: B ainda deve para A. Acertos B→A reduzem; A→B aumentam.
  const settledNet = st.settlements.reduce((a, t) => a + (t.paidBy === "B" ? t.amountCents : -t.amountCents), 0);
  const pending = st.sharedPaidA - shareA - settledNet;
  return { stats: st, pctA, shareA, shareB, settledNet, pending };
}

type BillStatus = { bill: Bill; paid: boolean; daysUntil: number; label: string; tone: "ok" | "warn" | "danger" | "dim" };
function billStatuses(state: State): BillStatus[] {
  const cur = currentMonthKey();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return state.bills.filter((b) => b.active).map((bill) => {
    const paid = bill.lastPaidMonth === cur;
    const [y = 1970, m = 1] = cur.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const due = new Date(y, m - 1, Math.min(bill.dueDay, lastDay));
    const daysUntil = Math.round((due.getTime() - today.getTime()) / 86400000);
    let label = `Vence dia ${bill.dueDay}`;
    let tone: BillStatus["tone"] = "dim";
    if (paid) { label = "Paga neste mês"; tone = "ok"; }
    else if (daysUntil < 0) { label = `Atrasada há ${-daysUntil} ${-daysUntil === 1 ? "dia" : "dias"}`; tone = "danger"; }
    else if (daysUntil === 0) { label = "Vence hoje"; tone = "warn"; }
    else if (daysUntil === 1) { label = "Vence amanhã"; tone = "warn"; }
    else if (daysUntil <= 7) { label = `Vence em ${daysUntil} dias`; tone = "warn"; }
    return { bill, paid, daysUntil, label, tone };
  }).sort((a, b) => a.bill.dueDay - b.bill.dueDay);
}

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("inicio");
  const [month, setMonth] = useState(currentMonthKey());
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const loaded = useRef(false);

  const save = useMutation({
    mutationFn: (s: State) => api.saveState({ state: s }),
    onError: () => showToast("Não consegui salvar agora. Verifique a conexão e tente de novo."),
  });
  const restore = useMutation({
    mutationFn: () => api.restoreDemo({}),
    onSuccess: (r) => { setState(r.state); setMonth(currentMonthKey()); queryClient.invalidateQueries({ queryKey: ["state"] }); showToast("Demo restaurada com os dados de exemplo."); },
    onError: () => showToast("Não consegui restaurar a demo."),
  });

  function showToast(msg: string) {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3400);
  }
  function update(next: State, msg?: string) {
    setState(next); save.mutate(next);
    if (msg) showToast(msg);
  }

  useEffect(() => {
    if (loaded.current || !query.data) return;
    loaded.current = true;
    if (query.data.state) {
      let s = query.data.state;
      const params = new URLSearchParams(window.location.search);
      const nome1 = params.get("nome1"), nome2 = params.get("nome2"), cidade = params.get("cidade"), cor = params.get("cor");
      if (nome1 || nome2 || cidade || (cor && THEMES[cor])) {
        s = {
          ...s,
          settings: {
            ...s.settings,
            personA: { ...s.settings.personA, name: nome1 ?? s.settings.personA.name },
            personB: { ...s.settings.personB, name: nome2 ?? s.settings.personB.name },
            city: cidade ?? s.settings.city,
            theme: cor && THEMES[cor] ? cor : s.settings.theme,
          },
        };
      }
      setState(s);
    }
  }, [query.data]);

  if (query.isPending || (query.data?.state && !state)) {
    return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]"><SafeAreaTopScrim backgroundColor="var(--bg)" /><p className="pt-16 text-center text-[var(--dim)]">Carregando os gastos do casal…</p></div>;
  }
  if (query.error) {
    return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]"><SafeAreaTopScrim backgroundColor="var(--bg)" /><div className="mx-auto max-w-md pt-16 text-center"><p className="font-semibold">Não consegui carregar os gastos.</p><button className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]" onClick={() => query.refetch()}>Tentar de novo</button></div></div>;
  }
  if (!state) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div className="mx-auto max-w-md pt-16 text-center">
          <Wallet className="mx-auto h-12 w-12 text-[var(--accent)]" aria-hidden />
          <h1 className="font-display mt-4 text-2xl font-extrabold">Gastos do Casal</h1>
          <p className="mt-2 text-[var(--dim)]">Entradas, despesas, contas fixas, metas e o acerto do mês calculado sem discussão. Comece com os dados de demonstração.</p>
          <button className="mt-6 rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]" disabled={restore.isPending} onClick={() => restore.mutate()}>
            {restore.isPending ? "Preparando…" : "Começar com a demonstração"}
          </button>
        </div>
      </div>
    );
  }

  const theme = THEMES[state.settings.theme] ?? THEMES.petroleo!;
  const style = {
    "--accent": theme.accent,
    "--accent-soft": `color-mix(in srgb, ${theme.accent} 14%, var(--surface))`,
  } as CSSProperties;
  const props: TabProps = { state, update, toast: showToast, month, setMonth, goTab: setTab };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]" style={style}>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4 sm:px-6">
        <header>
          <p className="text-sm font-semibold text-[var(--accent)]">{state.settings.city.trim() || "Sua cidade"}</p>
          <h1 className="font-display break-words text-2xl font-extrabold leading-tight sm:text-3xl">
            Gastos de {pname(state, "A")} e {pname(state, "B")}
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">Demonstração com dados fictícios · suas edições ficam salvas</p>
        </header>

        {tab === "inicio" && <InicioTab {...props} />}
        {tab === "lancamentos" && <LancamentosTab {...props} />}
        {tab === "contas" && <ContasTab {...props} />}
        {tab === "metas" && <MetasTab {...props} />}
        {tab === "personalizar" && <PersonalizarTab {...props} onRestore={() => restore.mutate()} restoring={restore.isPending} />}
      </main>

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-[var(--text)] px-4 py-3 text-center text-sm font-semibold text-[var(--bg)] shadow-lg">
          {toast}
        </div>
      )}

      <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {([
            ["inicio", "Início", Home],
            ["lancamentos", "Lançamentos", Receipt],
            ["contas", "Contas", CalendarClock],
            ["metas", "Metas", Target],
            ["personalizar", "Personalizar", SlidersHorizontal],
          ] as [Tab, string, LucideIcon][]).map(([key, label, Icon]) => (
            <button key={key} aria-label={label} aria-current={tab === key ? "page" : undefined}
              onClick={() => setTab(key)}
              className={`flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-semibold ${tab === key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <Icon className="h-6 w-6" aria-hidden />
              <span className="leading-none">{label}</span>
              {tab === key && <span className="h-1 w-6 rounded-full bg-[var(--accent)]" />}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

type TabProps = {
  state: State;
  update: (s: State, msg?: string) => void;
  toast: (m: string) => void;
  month: string;
  setMonth: (m: string) => void;
  goTab: (t: Tab) => void;
};

const inputCls = "mt-1 w-full min-w-0 rounded-2xl bg-[var(--bg)] px-3 py-2.5 ring-1 ring-[var(--border)]";
const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50";
const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 font-semibold ring-1 ring-[var(--border)]";

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <article className={`rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)] sm:p-5 ${className}`}>{children}</article>;
}
function Avatar({ state, who, size = "md" }: { state: State; who: Who; size?: "sm" | "md" }) {
  const name = pname(state, who);
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${size === "sm" ? "h-7 w-7 text-xs" : "h-10 w-10"}`}
      style={{ backgroundColor: who === "A" ? "var(--person-a-soft)" : "var(--person-b-soft)", color: who === "A" ? "var(--person-a)" : "var(--person-b)" }}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
function MonthNav({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const isCurrent = month >= currentMonthKey();
  return (
    <div className="mt-4 flex items-center justify-between gap-2">
      <button aria-label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] ring-1 ring-[var(--border)]">
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </button>
      <p className="font-display text-center text-lg font-extrabold">{monthLabel(month)}</p>
      <button aria-label="Próximo mês" disabled={isCurrent} onClick={() => setMonth(addMonths(month, 1))}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] ring-1 ring-[var(--border)] disabled:opacity-40">
        <ChevronRight className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="py-8 text-center">
      <Icon className="mx-auto h-10 w-10 text-[var(--dim)]" aria-hidden />
      <p className="mt-3 font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">{text}</p>
    </div>
  );
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold">{title}</h2>
          <button aria-label="Fechar" onClick={onClose} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-[var(--border)]">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function MoneyField({ label, cents, onCommit, ariaLabel }: { label: string; cents: number; onCommit: (c: number) => void; ariaLabel: string }) {
  const [value, setValue] = useState(centsToInput(cents));
  const [error, setError] = useState("");
  return (
    <label className="block text-sm font-semibold">{label}
      <input aria-label={ariaLabel} inputMode="decimal" value={value}
        onChange={(e) => { setValue(e.target.value); setError(""); }}
        onBlur={() => {
          const parsed = parseMoney(value);
          if (parsed === null) { setError("Valor inválido. Use o formato 1.234,56."); setValue(centsToInput(cents)); return; }
          setValue(centsToInput(parsed));
          if (parsed !== cents) onCommit(parsed);
        }}
        className={inputCls} />
      {error && <span role="alert" className="mt-1 block text-sm font-medium text-[var(--danger)]">{error}</span>}
    </label>
  );
}

function InicioTab({ state, update, toast, month, setMonth, goTab }: TabProps) {
  const st = monthStats(state, month);
  const prev = monthStats(state, addMonths(month, -1));
  const acerto = settlement(state, month);
  const nameA = pname(state, "A"), nameB = pname(state, "B");
  const s = state.settings;
  const [acertoAmount, setAcertoAmount] = useState("");
  const [newBudgetCat, setNewBudgetCat] = useState("");
  const [newBudgetLimit, setNewBudgetLimit] = useState("");

  const saiuDiff = prev.saiu > 0 ? Math.round(((st.saiu - prev.saiu) / prev.saiu) * 100) : null;
  const weekBills = billStatuses(state).filter((b) => !b.paid && b.daysUntil <= 7);
  const pendingFrom: Who | null = acerto.pending > 0 ? "B" : acerto.pending < 0 ? "A" : null;
  const pendingAmount = Math.abs(acerto.pending);
  const suggested = acertoAmount.trim() ? parseMoney(acertoAmount) : pendingAmount;

  function registerSettlement() {
    if (!pendingFrom) { toast("O acerto já está fechado neste mês."); return; }
    if (suggested === null || suggested <= 0) { toast("Informe um valor de acerto válido, ex.: 250,00."); return; }
    const date = month === currentMonthKey() ? todayStr() : `${month}-${pad(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate())}`;
    const tx: Tx = {
      id: uid(), kind: "acerto", description: `Acerto de ${monthShort(month)}`, category: "Acerto",
      amountCents: suggested, date, paidBy: pendingFrom, scope: "casal", method: "Pix",
      installmentsTotal: 1, installmentsPaid: 1, groupId: null, billId: null,
    };
    setAcertoAmount("");
    update({ ...state, transactions: [...state.transactions, tx] },
      `Acerto registrado: ${pname(state, pendingFrom)} transferiu ${brl(suggested)} para ${pname(state, pendingFrom === "A" ? "B" : "A")}.`);
  }

  function resumoText(): string {
    const lines: string[] = [
      `💰 *Gastos de ${nameA} e ${nameB} — ${monthShort(month)}*`,
      ``,
      `Entrou: ${brl(st.entrou)}`,
      `Saiu: ${brl(st.saiu)}`,
      `Saldo do mês: ${brl(st.saldo)}`,
      ``,
      `Quem pagou as despesas:`,
      `• ${nameA}: ${brl(st.paidA)}`,
      `• ${nameB}: ${brl(st.paidB)}`,
    ];
    if (st.byCategory.length) {
      lines.push(``, `Para onde foi o dinheiro:`);
      for (const c of st.byCategory.slice(0, 5)) lines.push(`• ${c.name}: ${brl(c.total)}`);
    }
    lines.push(``, `Despesas do casal: ${brl(acerto.stats.shared)} (parte de ${nameA}: ${brl(acerto.shareA)} · parte de ${nameB}: ${brl(acerto.shareB)})`);
    if (pendingFrom) lines.push(`Acerto pendente: ${pname(state, pendingFrom)} transfere ${brl(pendingAmount)} para ${pname(state, pendingFrom === "A" ? "B" : "A")}.`);
    else lines.push(`Acerto do mês fechado, ninguém deve nada. ✅`);
    if (weekBills.length) {
      lines.push(``, `Contas vencendo nesta semana:`);
      for (const b of weekBills) lines.push(`• ${b.bill.name}: ${brl(b.bill.amountCents)} (${b.label.toLowerCase()})`);
    }
    const openGoals = state.goals.filter((g) => g.savedCents < g.targetCents);
    if (openGoals.length) {
      lines.push(``, `Metas:`);
      for (const g of openGoals) lines.push(`• ${g.name}: ${brl(g.savedCents)} de ${brl(g.targetCents)} (${Math.round((g.savedCents / g.targetCents) * 100)}%)`);
    }
    return lines.join("\n");
  }

  const budgetRows = state.budgets.map((b) => {
    const spent = st.byCategory.find((c) => c.name === b.category)?.total ?? 0;
    const pct = b.limitCents > 0 ? Math.round((spent / b.limitCents) * 100) : 0;
    return { ...b, spent, pct };
  }).sort((a, b) => b.pct - a.pct);
  const availableBudgetCats = EXPENSE_CATS.map((c) => c.name).filter((n) => !state.budgets.some((b) => b.category === n));

  return (
    <section className="mt-2 space-y-4">
      <MonthNav month={month} setMonth={setMonth} />

      <article className="rounded-3xl bg-[var(--accent)] p-5 text-[var(--on-accent)] shadow-sm">
        <p className="text-sm font-semibold opacity-90">Saldo de {monthShort(month)}</p>
        <p className="font-display money mt-1 text-4xl font-black">{brl(st.saldo)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-black/15 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-90">Entrou</p>
            <p className="money mt-0.5 text-lg font-extrabold">{brl(st.entrou)}</p>
          </div>
          <div className="rounded-2xl bg-black/15 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-90">Saiu</p>
            <p className="money mt-0.5 text-lg font-extrabold">{brl(st.saiu)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm opacity-95">
          {prev.saiu === 0
            ? "Sem despesas no mês anterior para comparar."
            : saiuDiff === 0
              ? `Mesmo gasto do mês anterior (${brl(prev.saiu)}).`
              : `Vocês gastaram ${Math.abs(saiuDiff ?? 0)}% ${saiuDiff && saiuDiff > 0 ? "a mais" : "a menos"} que no mês anterior (${brl(prev.saiu)}).`}
        </p>
      </article>

      {weekBills.length > 0 && month === currentMonthKey() && (
        <button onClick={() => goTab("contas")} className="flex w-full items-start gap-3 rounded-3xl bg-[var(--warn-soft)] p-4 text-left ring-1 ring-[var(--warn)]">
          <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-[var(--warn)]" aria-hidden />
          <span className="min-w-0">
            <span className="font-bold">{weekBills.length} {weekBills.length === 1 ? "conta vence" : "contas vencem"} nesta semana</span>
            <span className="mt-0.5 block text-sm text-[var(--dim)]">
              {weekBills.map((b) => `${b.bill.name} (${brl(b.bill.amountCents)}, ${b.label.toLowerCase()})`).join(" · ")}
            </span>
            <span className="mt-1 block text-sm font-semibold text-[var(--warn)]">Ver contas e marcar como pagas →</span>
          </span>
        </button>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold">Quem gastou</h2>
          <button onClick={() => goTab("personalizar")} className="text-sm font-semibold text-[var(--accent)]">Editar nomes e rendas</button>
        </div>
        <div className="mt-3 space-y-3">
          {(["A", "B"] as Who[]).map((who) => {
            const paid = who === "A" ? st.paidA : st.paidB;
            const income = who === "A" ? s.personA.incomeCents : s.personB.incomeCents;
            const totalPaid = st.paidA + st.paidB;
            const pct = totalPaid > 0 ? Math.round((paid / totalPaid) * 100) : 0;
            return (
              <div key={who} className="flex items-center gap-3">
                <Avatar state={state} who={who} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="font-bold">{pname(state, who)}</p>
                    <p className="money font-extrabold">{brl(paid)} <span className="text-sm font-semibold text-[var(--dim)]">({pct}%)</span></p>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--bg)]" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: who === "A" ? "var(--person-a)" : "var(--person-b)" }} />
                  </div>
                  <p className="mt-1 text-sm text-[var(--dim)]">Renda mensal: <span className="money">{brl(income)}</span></p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <h2 className="font-display flex items-center gap-2 text-lg font-extrabold">
          <Scale className="h-6 w-6 text-[var(--accent)]" aria-hidden /> Acerto do mês
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Só entram as despesas marcadas como “do casal”. Escolha a regra e o acerto recalcula na hora.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Regra de divisão das despesas do casal">
          {([
            ["50", "50/50"],
            ["proporcional", "Proporcional à renda"],
            ["personalizado", "Percentual personalizado"],
          ] as [State["settings"]["splitMode"], string][]).map(([mode, label]) => (
            <button key={mode} aria-pressed={s.splitMode === mode}
              onClick={() => update({ ...state, settings: { ...s, splitMode: mode } }, `Divisão ${label.toLowerCase()} aplicada.`)}
              className={`rounded-full px-3.5 py-2 text-sm font-bold ring-1 ${s.splitMode === mode ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]" : "ring-[var(--border)]"}`}>
              {label}
            </button>
          ))}
        </div>
        {s.splitMode === "personalizado" && (
          <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3 ring-1 ring-[var(--border)]">
            <label className="block text-sm font-semibold" htmlFor="custom-pct">
              {nameA} paga {s.customPctA}% · {nameB} paga {100 - s.customPctA}%
            </label>
            <input id="custom-pct" aria-label={`Percentual de ${nameA} nas despesas do casal`} type="range" min={0} max={100} step={5}
              value={s.customPctA} className="mt-2 w-full accent-[var(--accent)]"
              onChange={(e) => update({ ...state, settings: { ...s, customPctA: Number(e.target.value) } })} />
          </div>
        )}
        <dl className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Despesas do casal no mês</dt><dd className="money font-bold">{brl(acerto.stats.shared)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Parte de {nameA} ({Math.round(acerto.pctA * 100)}%)</dt><dd className="money font-semibold">{brl(acerto.shareA)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Parte de {nameB} ({100 - Math.round(acerto.pctA * 100)}%)</dt><dd className="money font-semibold">{brl(acerto.shareB)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">{nameA} pagou</dt><dd className="money font-semibold">{brl(acerto.stats.sharedPaidA)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">{nameB} pagou</dt><dd className="money font-semibold">{brl(acerto.stats.sharedPaidB)}</dd></div>
          {acerto.stats.settlements.length > 0 && (
            <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Acertos já registrados</dt><dd className="money font-semibold">{brl(Math.abs(acerto.settledNet))}</dd></div>
          )}
        </dl>

        {acerto.stats.shared === 0 ? (
          <p className="mt-4 rounded-2xl bg-[var(--bg)] p-3 text-sm text-[var(--dim)] ring-1 ring-[var(--border)]">
            Nenhuma despesa do casal neste mês ainda. Lance uma despesa marcada como “do casal” para o acerto aparecer.
          </p>
        ) : pendingFrom ? (
          <div className="mt-4 rounded-2xl bg-[var(--accent-soft)] p-4">
            <p className="flex items-center gap-2 font-bold">
              <ArrowRightLeft className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden />
              <span>{pname(state, pendingFrom)} transfere <span className="money">{brl(pendingAmount)}</span> para {pname(state, pendingFrom === "A" ? "B" : "A")}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="min-w-36 flex-1 text-sm font-semibold">Valor do acerto (R$)
                <input aria-label="Valor do acerto em reais" inputMode="decimal" placeholder={centsToInput(pendingAmount)}
                  value={acertoAmount} onChange={(e) => setAcertoAmount(e.target.value)} className={inputCls} />
              </label>
              <button onClick={registerSettlement} className={btnPrimary}>
                <Check className="h-5 w-5" aria-hidden /> Registrar acerto feito
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--dim)]">Deixe o valor em branco para registrar o valor sugerido, ou informe outro se fizeram um acerto parcial.</p>
          </div>
        ) : (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-[var(--accent-soft)] p-4 font-bold">
            <Check className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden /> Acerto fechado: ninguém deve nada neste mês.
          </p>
        )}

        {acerto.stats.settlements.length > 0 && (
          <ul className="mt-3 space-y-2">
            {acerto.stats.settlements.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)]">
                <span className="min-w-0">
                  <span className="font-semibold">{pname(state, t.paidBy)} → {pname(state, t.paidBy === "A" ? "B" : "A")}</span>
                  <span className="block text-[var(--dim)]">{fmtDate(t.date)} · {t.method}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="money font-bold">{brl(t.amountCents)}</span>
                  <button aria-label={`Excluir acerto de ${brl(t.amountCents)}`}
                    onClick={() => update({ ...state, transactions: state.transactions.filter((x) => x.id !== t.id) }, "Acerto excluído. O pendente foi recalculado.")}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--danger)]">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-display text-lg font-extrabold">Para onde foi o dinheiro</h2>
        {st.byCategory.length === 0 ? (
          <EmptyState icon={Receipt} title="Nenhuma despesa neste mês" text="Lance a primeira despesa na aba Lançamentos e o gráfico por categoria aparece aqui." />
        ) : (
          <ul className="mt-3 space-y-3">
            {st.byCategory.map((c) => {
              const meta = catMeta(c.name);
              const Icon = meta.icon;
              const pct = st.saiu > 0 ? Math.round((c.total / st.saiu) * 100) : 0;
              return (
                <li key={c.name}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${meta.color} 16%, var(--surface))`, color: meta.color }}>
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="money shrink-0 font-bold">{brl(c.total)} <span className="font-semibold text-[var(--dim)]">({pct}%)</span></span>
                  </div>
                  <div className="ml-10 mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--bg)]" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: meta.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-display text-lg font-extrabold">Orçamento por categoria</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Limite mensal por categoria, com alerta ao passar de 80% e de 100%.</p>
        {budgetRows.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">Nenhum limite definido ainda. Escolha uma categoria abaixo para começar.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {budgetRows.map((b) => (
              <li key={b.category}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{b.category}</p>
                  <p className="money text-sm font-semibold">{brl(b.spent)} <span className="text-[var(--dim)]">de {brl(b.limitCents)} · {b.pct}%</span></p>
                </div>
                <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-[var(--bg)]" role="progressbar" aria-valuenow={Math.min(b.pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Orçamento de ${b.category}: ${b.pct}% usado`}>
                  <div className="h-full rounded-full" style={{
                    width: `${Math.min(b.pct, 100)}%`,
                    backgroundColor: b.pct >= 100 ? "var(--danger)" : b.pct >= 80 ? "var(--warn)" : "var(--accent)",
                  }} />
                </div>
                {b.pct >= 100 && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--danger)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> Passou do limite em {brl(b.spent - b.limitCents)}.
                  </p>
                )}
                {b.pct >= 80 && b.pct < 100 && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--warn)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> Atenção: já usou {b.pct}% do limite, restam {brl(b.limitCents - b.spent)}.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="min-w-36 flex-1">
                    <MoneyField key={`${b.category}-${b.limitCents}`} label={`Limite de ${b.category} (R$)`} ariaLabel={`Limite mensal de ${b.category} em reais`}
                      cents={b.limitCents}
                      onCommit={(c) => update({ ...state, budgets: state.budgets.map((x) => x.category === b.category ? { ...x, limitCents: c } : x) }, `Limite de ${b.category} atualizado para ${brl(c)}.`)} />
                  </div>
                  <button aria-label={`Remover orçamento de ${b.category}`}
                    onClick={() => update({ ...state, budgets: state.budgets.filter((x) => x.category !== b.category) }, `Orçamento de ${b.category} removido.`)}
                    className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--danger)] ring-1 ring-[var(--border)]">
                    <Trash2 className="h-5 w-5" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {availableBudgetCats.length > 0 && (
          <div className="mt-5 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-4">
            <label className="min-w-40 flex-1 text-sm font-semibold">Nova categoria com limite
              <select aria-label="Categoria do novo orçamento" value={newBudgetCat} onChange={(e) => setNewBudgetCat(e.target.value)} className={inputCls}>
                <option value="">Escolher categoria…</option>
                {availableBudgetCats.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="min-w-32 flex-1 text-sm font-semibold">Limite (R$)
              <input aria-label="Limite do novo orçamento em reais" inputMode="decimal" placeholder="Ex.: 600,00"
                value={newBudgetLimit} onChange={(e) => setNewBudgetLimit(e.target.value)} className={inputCls} />
            </label>
            <button className={btnPrimary} onClick={() => {
              const cents = parseMoney(newBudgetLimit);
              if (!newBudgetCat) { toast("Escolha a categoria do orçamento."); return; }
              if (cents === null || cents <= 0) { toast("Informe um limite válido, ex.: 600,00."); return; }
              update({ ...state, budgets: [...state.budgets, { category: newBudgetCat, limitCents: cents }] },
                `Orçamento de ${newBudgetCat} criado com limite de ${brl(cents)}.`);
              setNewBudgetCat(""); setNewBudgetLimit("");
            }}>
              <Plus className="h-5 w-5" aria-hidden /> Adicionar
            </button>
          </div>
        )}
      </Card>

      <button className={`${btnPrimary} w-full py-3.5 text-base`}
        onClick={async () => toast(await copyText(resumoText()) ? "Resumo do mês copiado, pronto para colar no WhatsApp." : "Não consegui copiar automaticamente.")}>
        <MessageCircle className="h-5 w-5" aria-hidden /> Copiar resumo do mês para WhatsApp
      </button>
    </section>
  );
}

function LancamentosTab({ state, update, toast, month, setMonth }: TabProps) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"todos" | "receita" | "despesa">("todos");
  const [whoFilter, setWhoFilter] = useState<"todos" | Who>("todos");
  const [scopeFilter, setScopeFilter] = useState<"todos" | "casal" | "pessoal">("todos");
  const [catFilter, setCatFilter] = useState("todas");
  const [editing, setEditing] = useState<Tx | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const monthTxs = state.transactions.filter((t) => t.date.startsWith(month) && t.kind !== "acerto");
  const categories = [...new Set(monthTxs.map((t) => t.category))].sort();
  const filtered = monthTxs.filter((t) => {
    if (kindFilter !== "todos" && t.kind !== kindFilter) return false;
    if (whoFilter !== "todos" && t.paidBy !== whoFilter) return false;
    if (scopeFilter !== "todos" && t.scope !== scopeFilter) return false;
    if (catFilter !== "todas" && t.category !== catFilter) return false;
    if (search.trim() && !norm(`${t.description} ${t.category} ${t.method}`).includes(norm(search))) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const groups = useMemo(() => {
    const map = new Map<string, Tx[]>();
    for (const t of filtered) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()];
  }, [filtered]);

  const totalIn = filtered.filter((t) => t.kind === "receita").reduce((a, t) => a + t.amountCents, 0);
  const totalOut = filtered.filter((t) => t.kind === "despesa").reduce((a, t) => a + t.amountCents, 0);

  function chip(active: boolean) {
    return `rounded-full px-3.5 py-2 text-sm font-bold ring-1 ${active ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]" : "ring-[var(--border)]"}`;
  }

  return (
    <section className="mt-2 space-y-4">
      <MonthNav month={month} setMonth={setMonth} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Lançamentos</h2>
          <p className="text-sm text-[var(--dim)]">
            {filtered.length} {filtered.length === 1 ? "lançamento" : "lançamentos"} · entrou <span className="money font-semibold">{brl(totalIn)}</span> · saiu <span className="money font-semibold">{brl(totalOut)}</span>
          </p>
        </div>
        <button onClick={() => setEditing("new")} className={btnPrimary}>
          <Plus className="h-5 w-5" aria-hidden /> Novo lançamento
        </button>
      </div>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--dim)]" aria-hidden />
        <input aria-label="Buscar lançamento" placeholder="Buscar por descrição, categoria ou forma de pagamento"
          value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-full bg-[var(--surface)] py-3 pl-11 pr-4 ring-1 ring-[var(--border)]" />
      </label>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
          <button aria-pressed={kindFilter === "todos"} className={chip(kindFilter === "todos")} onClick={() => setKindFilter("todos")}>Todos</button>
          <button aria-pressed={kindFilter === "receita"} className={chip(kindFilter === "receita")} onClick={() => setKindFilter("receita")}>Receitas</button>
          <button aria-pressed={kindFilter === "despesa"} className={chip(kindFilter === "despesa")} onClick={() => setKindFilter("despesa")}>Despesas</button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por pessoa e escopo">
          <button aria-pressed={whoFilter === "todos"} className={chip(whoFilter === "todos")} onClick={() => setWhoFilter("todos")}>Os dois</button>
          <button aria-pressed={whoFilter === "A"} className={chip(whoFilter === "A")} onClick={() => setWhoFilter("A")}>{pname(state, "A")}</button>
          <button aria-pressed={whoFilter === "B"} className={chip(whoFilter === "B")} onClick={() => setWhoFilter("B")}>{pname(state, "B")}</button>
          <button aria-pressed={scopeFilter === "casal"} className={chip(scopeFilter === "casal")} onClick={() => setScopeFilter(scopeFilter === "casal" ? "todos" : "casal")}>Do casal</button>
          <button aria-pressed={scopeFilter === "pessoal"} className={chip(scopeFilter === "pessoal")} onClick={() => setScopeFilter(scopeFilter === "pessoal" ? "todos" : "pessoal")}>Pessoal</button>
        </div>
        <label className="block text-sm font-semibold">Categoria
          <select aria-label="Filtrar por categoria" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputCls}>
            <option value="todas">Todas as categorias</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {monthTxs.length === 0 ? (
        <Card>
          <EmptyState icon={Receipt} title={`Nenhum lançamento em ${monthShort(month)}`}
            text="Toque em “Novo lançamento” para registrar a primeira receita ou despesa deste mês." />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={Search} title="Nada encontrado com esses filtros"
            text="Tente outra busca ou limpe os filtros para ver todos os lançamentos do mês." />
          <button className={`${btnGhost} mx-auto flex`} onClick={() => { setSearch(""); setKindFilter("todos"); setWhoFilter("todos"); setScopeFilter("todos"); setCatFilter("todas"); }}>
            Limpar filtros
          </button>
        </Card>
      ) : (
        groups.map(([date, txs]) => (
          <div key={date}>
            <p className="mb-2 text-sm font-bold text-[var(--dim)]">{fmtDate(date)}</p>
            <Card className="!p-2 sm:!p-2">
              <ul className="divide-y divide-[var(--border)]">
                {txs.map((t) => {
                  const meta = catMeta(t.category);
                  const Icon = meta.icon;
                  return (
                    <li key={t.id} className="px-2 py-3">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                          style={{ backgroundColor: `color-mix(in srgb, ${meta.color} 16%, var(--surface))`, color: meta.color }}>
                          <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-bold leading-snug">{t.description}</p>
                          <p className="mt-0.5 text-sm text-[var(--dim)]">
                            {t.category} · {t.scope === "casal" ? "do casal" : `pessoal de ${pname(state, t.paidBy)}`} · {t.method}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[var(--dim)]">
                            <Avatar state={state} who={t.paidBy} size="sm" />
                            <span>{t.kind === "receita" ? `Recebido por ${pname(state, t.paidBy)}` : `Pago por ${pname(state, t.paidBy)}`}</span>
                          </p>
                          {t.installmentsTotal > 1 && (
                            <p className="mt-1 inline-block rounded-full bg-[var(--warn-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--warn)]">
                              Parcela {t.installmentsPaid} de {t.installmentsTotal} · faltam {t.installmentsTotal - t.installmentsPaid} de {brl(t.amountCents)}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`money font-extrabold ${t.kind === "receita" ? "text-[var(--accent)]" : ""}`}>
                            {t.kind === "receita" ? "+" : "−"} {brl(t.amountCents)}
                          </p>
                          <div className="mt-1 flex justify-end gap-1">
                            <button aria-label={`Editar ${t.description}`} onClick={() => setEditing(t)}
                              className="flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-[var(--border)]">
                              <Pencil className="h-4 w-4" aria-hidden />
                            </button>
                            <button aria-label={`Excluir ${t.description}`} onClick={() => setConfirmDelete(confirmDelete === t.id ? null : t.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--danger)] ring-1 ring-[var(--border)]">
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </div>
                      {confirmDelete === t.id && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--danger-soft)] p-3">
                          <p className="w-full text-sm font-semibold">Excluir “{t.description}” de {brl(t.amountCents)}?</p>
                          <button className="rounded-full bg-[var(--danger)] px-4 py-2 text-sm font-bold text-white"
                            onClick={() => { setConfirmDelete(null); update({ ...state, transactions: state.transactions.filter((x) => x.id !== t.id) }, `“${t.description}” excluído.`); }}>
                            Sim, excluir
                          </button>
                          <button className={`${btnGhost} !py-2 text-sm`} onClick={() => setConfirmDelete(null)}>Cancelar</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        ))
      )}

      {editing && (
        <TxForm state={state} tx={editing === "new" ? null : editing} month={month}
          onClose={() => setEditing(null)}
          onSave={(tx, isNew) => {
            setEditing(null);
            update(
              { ...state, transactions: isNew ? [...state.transactions, tx] : state.transactions.map((x) => x.id === tx.id ? tx : x) },
              isNew ? `${tx.kind === "receita" ? "Receita" : "Despesa"} “${tx.description}” lançada: ${brl(tx.amountCents)}.` : `“${tx.description}” atualizado.`,
            );
            if (!tx.date.startsWith(month)) setMonth(tx.date.slice(0, 7));
          }} />
      )}
    </section>
  );
}

function TxForm({ state, tx, month, onClose, onSave }: {
  state: State; tx: Tx | null; month: string;
  onClose: () => void; onSave: (tx: Tx, isNew: boolean) => void;
}) {
  const [kind, setKind] = useState<"receita" | "despesa">(tx?.kind === "receita" ? "receita" : "despesa");
  const [description, setDescription] = useState(tx?.description ?? "");
  const [amount, setAmount] = useState(tx ? centsToInput(tx.amountCents) : "");
  const [date, setDate] = useState(tx?.date ?? (month === currentMonthKey() ? todayStr() : `${month}-01`));
  const [category, setCategory] = useState(tx?.category ?? "Mercado");
  const [paidBy, setPaidBy] = useState<Who>(tx?.paidBy ?? "A");
  const [scope, setScope] = useState<"casal" | "pessoal">(tx?.scope ?? "casal");
  const [method, setMethod] = useState(tx?.method ?? "Pix");
  const [parcelado, setParcelado] = useState((tx?.installmentsTotal ?? 1) > 1);
  const [instTotal, setInstTotal] = useState(String(tx?.installmentsTotal ?? 3));
  const [instPaid, setInstPaid] = useState(String(tx?.installmentsPaid ?? 1));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const cats = kind === "receita" ? INCOME_CATS : EXPENSE_CATS;
  function changeKind(k: "receita" | "despesa") {
    setKind(k);
    const list = k === "receita" ? INCOME_CATS : EXPENSE_CATS;
    if (!list.some((c) => c.name === category)) setCategory(list[0]?.name ?? "Outros");
    if (k === "receita") setParcelado(false);
  }
  function submit() {
    const errs: Record<string, string> = {};
    const cents = parseMoney(amount);
    if (!description.trim()) errs.description = "Descreva o lançamento, ex.: Mercado da semana.";
    if (cents === null || cents <= 0) errs.amount = "Informe um valor maior que zero, ex.: 189,90.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.date = "Escolha a data do lançamento.";
    const total = Number(instTotal), paid = Number(instPaid);
    if (parcelado) {
      if (!Number.isInteger(total) || total < 2 || total > 60) errs.instTotal = "Número de parcelas entre 2 e 60.";
      if (!Number.isInteger(paid) || paid < 1 || paid > total) errs.instPaid = "Parcela atual entre 1 e o total de parcelas.";
    }
    setErrors(errs);
    if (Object.keys(errs).length || cents === null) return;
    onSave({
      id: tx?.id ?? uid(),
      kind, description: description.trim(), category, amountCents: cents, date,
      paidBy, scope, method,
      installmentsTotal: parcelado ? total : 1,
      installmentsPaid: parcelado ? paid : 1,
      groupId: parcelado ? (tx?.groupId ?? uid()) : null,
      billId: tx?.billId ?? null,
    }, !tx);
  }
  const err = (k: string) => errors[k] ? <span role="alert" className="mt-1 block text-sm font-medium text-[var(--danger)]">{errors[k]}</span> : null;

  return (
    <Modal title={tx ? "Editar lançamento" : "Novo lançamento"} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo do lançamento">
          {(["despesa", "receita"] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => changeKind(k)}
              className={`rounded-2xl py-3 font-extrabold ring-1 ${kind === k ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]" : "ring-[var(--border)]"}`}>
              {k === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>
        <label className="block text-sm font-semibold">Descrição
          <input {...FIELDS.saveState.state.transactions.description} aria-label="Descrição do lançamento" value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder={kind === "despesa" ? "Ex.: Mercado da semana" : "Ex.: Salário"} className={inputCls} />
          {err("description")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">{parcelado ? "Valor da parcela (R$)" : "Valor (R$)"}
            <input aria-label="Valor do lançamento em reais" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="Ex.: 189,90" className={inputCls} />
            {err("amount")}
          </label>
          <label className="block text-sm font-semibold">Data
            <input aria-label="Data do lançamento" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            {err("date")}
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Categoria
            <select aria-label="Categoria do lançamento" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {cats.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Forma de pagamento
            <select aria-label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
        <div>
          <p className="text-sm font-semibold">{kind === "receita" ? "Quem recebeu" : "Quem pagou"}</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={kind === "receita" ? "Quem recebeu" : "Quem pagou"}>
            {(["A", "B"] as Who[]).map((who) => (
              <button key={who} aria-pressed={paidBy === who} onClick={() => setPaidBy(who)}
                className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 font-bold ring-2 ${paidBy === who ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>
                <Avatar state={state} who={who} size="sm" /> {pname(state, who)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">É do casal ou pessoal?</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Escopo do lançamento">
            <button aria-pressed={scope === "casal"} onClick={() => setScope("casal")}
              className={`rounded-2xl py-2.5 font-bold ring-2 ${scope === "casal" ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>
              Do casal
            </button>
            <button aria-pressed={scope === "pessoal"} onClick={() => setScope("pessoal")}
              className={`rounded-2xl py-2.5 font-bold ring-2 ${scope === "pessoal" ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>
              Pessoal de {pname(state, paidBy)}
            </button>
          </div>
          <p className="mt-1.5 text-sm text-[var(--dim)]">Só o que é “do casal” entra no cálculo do acerto do mês.</p>
        </div>
        {kind === "despesa" && (
          <div className="rounded-2xl bg-[var(--bg)] p-3 ring-1 ring-[var(--border)]">
            <label className="flex items-center gap-3 font-semibold">
              <input type="checkbox" checked={parcelado} onChange={(e) => setParcelado(e.target.checked)}
                aria-label="Compra parcelada" className="h-5 w-5 accent-[var(--accent)]" />
              Compra parcelada
            </label>
            {parcelado && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold">Total de parcelas
                  <input {...FIELDS.saveState.state.transactions.installmentsTotal} aria-label="Total de parcelas" value={instTotal}
                    onChange={(e) => setInstTotal(e.target.value)} className={inputCls} />
                  {err("instTotal")}
                </label>
                <label className="block text-sm font-semibold">Parcela atual
                  <input {...FIELDS.saveState.state.transactions.installmentsPaid} aria-label="Parcela atual" value={instPaid}
                    onChange={(e) => setInstPaid(e.target.value)} className={inputCls} />
                  {err("instPaid")}
                </label>
                <p className="col-span-2 text-sm text-[var(--dim)]">
                  O valor acima é o de cada parcela. Faltam {Math.max(Number(instTotal) - Number(instPaid) || 0, 0)} parcelas depois desta.
                </p>
              </div>
            )}
          </div>
        )}
        <div className="flex gap-2 pt-1">
          <button onClick={submit} className={`${btnPrimary} flex-1 py-3`}>
            <Check className="h-5 w-5" aria-hidden /> {tx ? "Salvar alterações" : "Lançar"}
          </button>
          <button onClick={onClose} className={btnGhost}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}

function ContasTab({ state, update, toast }: TabProps) {
  const [editing, setEditing] = useState<Bill | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const statuses = billStatuses(state);
  const cur = currentMonthKey();
  const totalFixed = statuses.reduce((a, b) => a + b.bill.amountCents, 0);
  const totalPaid = statuses.filter((b) => b.paid).reduce((a, b) => a + b.bill.amountCents, 0);
  const weekBills = statuses.filter((b) => !b.paid && b.daysUntil <= 7);

  // Parcelamentos: um item por grupo, na parcela mais recente lançada.
  const groups = new Map<string, Tx>();
  for (const t of state.transactions) {
    if (t.kind !== "despesa" || t.installmentsTotal <= 1) continue;
    const key = t.groupId ?? t.id;
    const existing = groups.get(key);
    if (!existing || t.installmentsPaid > existing.installmentsPaid) groups.set(key, t);
  }
  const installments = [...groups.values()].filter((t) => t.installmentsPaid < t.installmentsTotal)
    .sort((a, b) => a.description.localeCompare(b.description));
  const committed = installments.reduce((a, t) => a + t.amountCents * (t.installmentsTotal - t.installmentsPaid), 0);

  function markPaid(bill: Bill) {
    const tx: Tx = {
      id: uid(), kind: "despesa", description: bill.name, category: bill.category,
      amountCents: bill.amountCents, date: todayStr(), paidBy: bill.paidBy, scope: bill.scope,
      method: bill.method, installmentsTotal: 1, installmentsPaid: 1, groupId: null, billId: bill.id,
    };
    update({
      ...state,
      bills: state.bills.map((b) => b.id === bill.id ? { ...b, lastPaidMonth: cur } : b),
      transactions: [...state.transactions, tx],
    }, `“${bill.name}” marcada como paga e lançada em ${monthShort(cur)}: ${brl(bill.amountCents)}.`);
  }
  function undoPaid(bill: Bill) {
    const remaining = state.transactions.filter((t) => !(t.billId === bill.id && t.date.startsWith(cur)));
    const lastOther = remaining.filter((t) => t.billId === bill.id).map((t) => t.date.slice(0, 7)).sort().pop() ?? null;
    update({
      ...state,
      bills: state.bills.map((b) => b.id === bill.id ? { ...b, lastPaidMonth: lastOther } : b),
      transactions: remaining,
    }, `Pagamento de “${bill.name}” desfeito e lançamento removido.`);
  }
  function nextInstallment(t: Tx) {
    const next: Tx = {
      ...t, id: uid(), date: todayStr(), installmentsPaid: t.installmentsPaid + 1,
    };
    update({ ...state, transactions: [...state.transactions, next] },
      `Parcela ${next.installmentsPaid} de ${t.installmentsTotal} de “${t.description}” lançada: ${brl(t.amountCents)}.`);
  }

  const toneCls = { ok: "bg-[var(--accent-soft)] text-[var(--accent)]", warn: "bg-[var(--warn-soft)] text-[var(--warn)]", danger: "bg-[var(--danger-soft)] text-[var(--danger)]", dim: "bg-[var(--bg)] text-[var(--dim)]" };

  return (
    <section className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Contas fixas</h2>
          <p className="text-sm text-[var(--dim)]">
            Total fixo do mês: <span className="money font-semibold">{brl(totalFixed)}</span> · já pago: <span className="money font-semibold">{brl(totalPaid)}</span> · falta: <span className="money font-semibold">{brl(totalFixed - totalPaid)}</span>
          </p>
        </div>
        <button onClick={() => setEditing("new")} className={btnPrimary}>
          <Plus className="h-5 w-5" aria-hidden /> Nova conta
        </button>
      </div>

      {weekBills.length > 0 && (
        <div className="flex items-start gap-3 rounded-3xl bg-[var(--warn-soft)] p-4 ring-1 ring-[var(--warn)]">
          <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-[var(--warn)]" aria-hidden />
          <div className="min-w-0">
            <p className="font-bold">Contas da semana: {brl(weekBills.reduce((a, b) => a + b.bill.amountCents, 0))}</p>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {weekBills.map((b) => `${b.bill.name} — ${brl(b.bill.amountCents)} (${b.label.toLowerCase()})`).join(" · ")}
            </p>
          </div>
        </div>
      )}

      {statuses.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarClock} title="Nenhuma conta fixa cadastrada"
            text="Cadastre aluguel, luz, internet e outras contas que vencem todo mês para receber o alerta da semana." />
        </Card>
      ) : (
        <Card className="!p-2 sm:!p-2">
          <ul className="divide-y divide-[var(--border)]">
            {statuses.map(({ bill, paid, label, tone }) => {
              const meta = catMeta(bill.category);
              const Icon = meta.icon;
              return (
                <li key={bill.id} className="px-2 py-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: `color-mix(in srgb, ${meta.color} 16%, var(--surface))`, color: meta.color }}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold leading-snug">{bill.name}</p>
                      <p className="mt-0.5 text-sm text-[var(--dim)]">
                        {bill.category} · vence dia {bill.dueDay} · {bill.method}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[var(--dim)]">
                        <Avatar state={state} who={bill.paidBy} size="sm" />
                        <span>{pname(state, bill.paidBy)} paga · {bill.scope === "casal" ? "do casal" : "pessoal"}</span>
                      </p>
                      <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${toneCls[tone]}`}>{label}</span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="money font-extrabold">{brl(bill.amountCents)}</p>
                      <div className="mt-1 flex justify-end gap-1">
                        <button aria-label={`Editar conta ${bill.name}`} onClick={() => setEditing(bill)}
                          className="flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-[var(--border)]">
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button aria-label={`Excluir conta ${bill.name}`} onClick={() => setConfirmDelete(confirmDelete === bill.id ? null : bill.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--danger)] ring-1 ring-[var(--border)]">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5">
                    {paid ? (
                      <button onClick={() => undoPaid(bill)} className={`${btnGhost} !py-2 text-sm`}>
                        <RotateCcw className="h-4 w-4" aria-hidden /> Desfazer pagamento
                      </button>
                    ) : (
                      <button onClick={() => markPaid(bill)} className={`${btnPrimary} !py-2 text-sm`}>
                        <Check className="h-4 w-4" aria-hidden /> Marcar como paga
                      </button>
                    )}
                  </div>
                  {confirmDelete === bill.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--danger-soft)] p-3">
                      <p className="w-full text-sm font-semibold">Excluir a conta fixa “{bill.name}”? Os lançamentos já feitos continuam.</p>
                      <button className="rounded-full bg-[var(--danger)] px-4 py-2 text-sm font-bold text-white"
                        onClick={() => { setConfirmDelete(null); update({ ...state, bills: state.bills.filter((b) => b.id !== bill.id) }, `Conta “${bill.name}” excluída.`); }}>
                        Sim, excluir
                      </button>
                      <button className={`${btnGhost} !py-2 text-sm`} onClick={() => setConfirmDelete(null)}>Cancelar</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-display text-lg font-extrabold">Parcelamentos em andamento</h2>
        {installments.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma compra parcelada em aberto. Ao lançar uma despesa, marque “Compra parcelada” para acompanhar aqui.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Total ainda comprometido: <span className="money font-bold text-[var(--text)]">{brl(committed)}</span>
            </p>
            <ul className="mt-3 space-y-3">
              {installments.map((t) => {
                const remaining = t.installmentsTotal - t.installmentsPaid;
                const pct = Math.round((t.installmentsPaid / t.installmentsTotal) * 100);
                return (
                  <li key={t.groupId ?? t.id} className="rounded-2xl bg-[var(--bg)] p-3 ring-1 ring-[var(--border)]">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-bold">{t.description}</p>
                      <p className="money text-sm font-semibold">{remaining} × {brl(t.amountCents)} = {brl(remaining * t.amountCents)}</p>
                    </div>
                    <p className="mt-0.5 text-sm text-[var(--dim)]">
                      Parcela {t.installmentsPaid} de {t.installmentsTotal} paga · {pname(state, t.paidBy)} paga no {t.method.toLowerCase()}
                    </p>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--surface)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${t.description}: ${t.installmentsPaid} de ${t.installmentsTotal} parcelas pagas`}>
                      <div className="h-full rounded-full bg-[var(--warn)]" style={{ width: `${pct}%` }} />
                    </div>
                    <button onClick={() => nextInstallment(t)} className={`${btnGhost} mt-3 !py-2 text-sm`}>
                      <Plus className="h-4 w-4" aria-hidden /> Lançar parcela {t.installmentsPaid + 1} agora
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      {editing && (
        <BillForm state={state} bill={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSave={(bill, isNew) => {
            setEditing(null);
            update({ ...state, bills: isNew ? [...state.bills, bill] : state.bills.map((b) => b.id === bill.id ? bill : b) },
              isNew ? `Conta “${bill.name}” criada, vencendo todo dia ${bill.dueDay}.` : `Conta “${bill.name}” atualizada.`);
          }} />
      )}
    </section>
  );
}

function BillForm({ state, bill, onClose, onSave }: {
  state: State; bill: Bill | null; onClose: () => void; onSave: (b: Bill, isNew: boolean) => void;
}) {
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? centsToInput(bill.amountCents) : "");
  const [dueDay, setDueDay] = useState(String(bill?.dueDay ?? 10));
  const [category, setCategory] = useState(bill?.category ?? "Contas da casa");
  const [paidBy, setPaidBy] = useState<Who>(bill?.paidBy ?? "A");
  const [scope, setScope] = useState<"casal" | "pessoal">(bill?.scope ?? "casal");
  const [method, setMethod] = useState(bill?.method ?? "Boleto");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const errs: Record<string, string> = {};
    const cents = parseMoney(amount);
    const day = Number(dueDay);
    if (!name.trim()) errs.name = "Dê um nome para a conta, ex.: Conta de luz.";
    if (cents === null || cents <= 0) errs.amount = "Informe um valor maior que zero, ex.: 187,42.";
    if (!Number.isInteger(day) || day < 1 || day > 31) errs.dueDay = "Dia de vencimento entre 1 e 31.";
    setErrors(errs);
    if (Object.keys(errs).length || cents === null) return;
    onSave({
      id: bill?.id ?? uid(), name: name.trim(), category, amountCents: cents, dueDay: day,
      paidBy, scope, method, active: true, lastPaidMonth: bill?.lastPaidMonth ?? null,
    }, !bill);
  }
  const err = (k: string) => errors[k] ? <span role="alert" className="mt-1 block text-sm font-medium text-[var(--danger)]">{errors[k]}</span> : null;

  return (
    <Modal title={bill ? "Editar conta fixa" : "Nova conta fixa"} onClose={onClose}>
      <div className="space-y-4">
        <label className="block text-sm font-semibold">Nome da conta
          <input {...FIELDS.saveState.state.bills.name} aria-label="Nome da conta fixa" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Conta de luz" className={inputCls} />
          {err("name")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Valor mensal (R$)
            <input aria-label="Valor mensal da conta em reais" inputMode="decimal" value={amount}
              onChange={(e) => setAmount(e.target.value)} placeholder="Ex.: 187,42" className={inputCls} />
            {err("amount")}
          </label>
          <label className="block text-sm font-semibold">Vence todo dia
            <input {...FIELDS.saveState.state.bills.dueDay} aria-label="Dia de vencimento da conta" value={dueDay}
              onChange={(e) => setDueDay(e.target.value)} className={inputCls} />
            {err("dueDay")}
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Categoria
            <select aria-label="Categoria da conta" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {EXPENSE_CATS.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Forma de pagamento
            <select aria-label="Forma de pagamento da conta" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
        <div>
          <p className="text-sm font-semibold">Quem paga</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Quem paga a conta">
            {(["A", "B"] as Who[]).map((who) => (
              <button key={who} aria-pressed={paidBy === who} onClick={() => setPaidBy(who)}
                className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 font-bold ring-2 ${paidBy === who ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>
                <Avatar state={state} who={who} size="sm" /> {pname(state, who)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">É do casal ou pessoal?</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Escopo da conta">
            <button aria-pressed={scope === "casal"} onClick={() => setScope("casal")}
              className={`rounded-2xl py-2.5 font-bold ring-2 ${scope === "casal" ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>Do casal</button>
            <button aria-pressed={scope === "pessoal"} onClick={() => setScope("pessoal")}
              className={`rounded-2xl py-2.5 font-bold ring-2 ${scope === "pessoal" ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>Pessoal de {pname(state, paidBy)}</button>
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={submit} className={`${btnPrimary} flex-1 py-3`}>
            <Check className="h-5 w-5" aria-hidden /> {bill ? "Salvar alterações" : "Criar conta"}
          </button>
          <button onClick={onClose} className={btnGhost}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}

function goalForecast(goal: Goal): string {
  const remaining = goal.targetCents - goal.savedCents;
  if (remaining <= 0) return "Meta alcançada! 🎉";
  let monthly = goal.monthlyCents;
  let basis = "aporte mensal";
  if (monthly <= 0) {
    const cutoff = addMonths(currentMonthKey(), -2);
    const recent = goal.deposits.filter((d) => d.date.slice(0, 7) >= cutoff)
      .reduce((a, d) => a + d.amountCents, 0);
    monthly = Math.round(recent / 3);
    basis = "ritmo dos depósitos recentes";
  }
  if (monthly <= 0) return "Defina um aporte mensal para prever a conclusão.";
  const months = Math.ceil(remaining / monthly);
  return `No ${basis} de ${brl(monthly)}, vocês concluem em ${monthShort(addMonths(currentMonthKey(), months))} (${months} ${months === 1 ? "mês" : "meses"}).`;
}

function MetasTab({ state, update, toast }: TabProps) {
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [depositGoal, setDepositGoal] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositBy, setDepositBy] = useState<Who>("A");
  const totalSaved = state.goals.reduce((a, g) => a + g.savedCents, 0);
  const totalTarget = state.goals.reduce((a, g) => a + g.targetCents, 0);

  function deposit(goal: Goal) {
    const cents = parseMoney(depositAmount);
    if (cents === null || cents <= 0) { toast("Informe um valor de depósito válido, ex.: 300,00."); return; }
    const reached = goal.savedCents + cents >= goal.targetCents && goal.savedCents < goal.targetCents;
    update({
      ...state,
      goals: state.goals.map((g) => g.id === goal.id ? {
        ...g,
        savedCents: g.savedCents + cents,
        deposits: [{ id: uid(), amountCents: cents, date: todayStr(), by: depositBy }, ...g.deposits],
      } : g),
    }, reached
      ? `Depósito de ${brl(cents)} registrado — meta “${goal.name}” alcançada! 🎉`
      : `Depósito de ${brl(cents)} de ${pname(state, depositBy)} registrado em “${goal.name}”.`);
    setDepositAmount("");
    setDepositGoal(null);
  }

  return (
    <section className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Metas do casal</h2>
          <p className="text-sm text-[var(--dim)]">
            Guardado até agora: <span className="money font-semibold">{brl(totalSaved)}</span>
            {totalTarget > 0 && <> de <span className="money font-semibold">{brl(totalTarget)}</span> ({Math.round((totalSaved / totalTarget) * 100)}%)</>}
          </p>
        </div>
        <button onClick={() => setEditing("new")} className={btnPrimary}>
          <Plus className="h-5 w-5" aria-hidden /> Nova meta
        </button>
      </div>

      {state.goals.length === 0 ? (
        <Card>
          <EmptyState icon={PiggyBank} title="Nenhuma meta ainda"
            text="Crie a primeira meta — reserva de emergência, uma viagem, trocar o carro — e acompanhe o progresso depósito a depósito." />
        </Card>
      ) : state.goals.map((goal) => {
        const pct = goal.targetCents > 0 ? Math.min(Math.round((goal.savedCents / goal.targetCents) * 100), 100) : 0;
        const done = goal.savedCents >= goal.targetCents;
        return (
          <Card key={goal.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display break-words text-lg font-extrabold leading-snug">{goal.name}</h3>
                <p className="money mt-0.5 text-sm text-[var(--dim)]">
                  {brl(goal.savedCents)} de {brl(goal.targetCents)} · {pct}%
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button aria-label={`Editar meta ${goal.name}`} onClick={() => setEditing(goal)}
                  className="flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-[var(--border)]">
                  <Pencil className="h-4 w-4" aria-hidden />
                </button>
                <button aria-label={`Excluir meta ${goal.name}`} onClick={() => setConfirmDelete(confirmDelete === goal.id ? null : goal.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--danger)] ring-1 ring-[var(--border)]">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
            <div className="mt-3 h-3.5 overflow-hidden rounded-full bg-[var(--bg)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Meta ${goal.name}: ${pct}% concluída`}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: done ? "var(--accent)" : "color-mix(in srgb, var(--accent) 70%, var(--person-b))" }} />
            </div>
            <p className="mt-2 text-sm">
              {done
                ? <span className="flex items-center gap-1.5 font-bold text-[var(--accent)]"><Confetti className="h-4 w-4" aria-hidden /> Meta alcançada! Sobrou {brl(goal.savedCents - goal.targetCents)} além do alvo.</span>
                : <>Faltam <span className="money font-bold">{brl(goal.targetCents - goal.savedCents)}</span>
                    {goal.monthlyCents > 0 && <> · aporte planejado de <span className="money font-semibold">{brl(goal.monthlyCents)}/mês</span></>}</>}
            </p>
            {!done && <p className="mt-1 text-sm text-[var(--dim)]">{goalForecast(goal)}</p>}

            {goal.deposits.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {goal.deposits.slice(0, 3).map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 text-sm text-[var(--dim)]">
                    <span className="flex items-center gap-1.5">
                      <Avatar state={state} who={d.by} size="sm" />
                      {pname(state, d.by)} depositou em {fmtDate(d.date)}
                    </span>
                    <span className="money font-semibold text-[var(--text)]">+ {brl(d.amountCents)}</span>
                  </li>
                ))}
              </ul>
            )}

            {depositGoal === goal.id ? (
              <div className="mt-4 rounded-2xl bg-[var(--bg)] p-3 ring-1 ring-[var(--border)]">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-32 flex-1 text-sm font-semibold">Valor do depósito (R$)
                    <input aria-label={`Valor do depósito em ${goal.name} em reais`} inputMode="decimal" placeholder="Ex.: 300,00"
                      value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className={inputCls} />
                  </label>
                  <div className="flex gap-2" role="group" aria-label="Quem depositou">
                    {(["A", "B"] as Who[]).map((who) => (
                      <button key={who} aria-pressed={depositBy === who} aria-label={`${pname(state, who)} depositou`}
                        onClick={() => setDepositBy(who)}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-bold ring-2 ${depositBy === who ? "ring-[var(--accent)] bg-[var(--accent-soft)]" : "ring-[var(--border)]"}`}>
                        <Avatar state={state} who={who} size="sm" /> {pname(state, who)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => deposit(goal)} className={`${btnPrimary} flex-1`}>
                    <PiggyBank className="h-5 w-5" aria-hidden /> Confirmar depósito
                  </button>
                  <button onClick={() => setDepositGoal(null)} className={btnGhost}>Cancelar</button>
                </div>
              </div>
            ) : (
              <button onClick={() => { setDepositGoal(goal.id); setDepositAmount(goal.monthlyCents > 0 ? centsToInput(Math.round(goal.monthlyCents / 2)) : ""); }}
                className={`${btnPrimary} mt-4`}>
                <Plus className="h-5 w-5" aria-hidden /> Depositar
              </button>
            )}

            {confirmDelete === goal.id && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--danger-soft)] p-3">
                <p className="w-full text-sm font-semibold">Excluir a meta “{goal.name}” e seus depósitos?</p>
                <button className="rounded-full bg-[var(--danger)] px-4 py-2 text-sm font-bold text-white"
                  onClick={() => { setConfirmDelete(null); update({ ...state, goals: state.goals.filter((g) => g.id !== goal.id) }, `Meta “${goal.name}” excluída.`); }}>
                  Sim, excluir
                </button>
                <button className={`${btnGhost} !py-2 text-sm`} onClick={() => setConfirmDelete(null)}>Cancelar</button>
              </div>
            )}
          </Card>
        );
      })}

      {editing && (
        <GoalForm goal={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSave={(goal, isNew) => {
            setEditing(null);
            update({ ...state, goals: isNew ? [...state.goals, goal] : state.goals.map((g) => g.id === goal.id ? goal : g) },
              isNew ? `Meta “${goal.name}” criada: alvo de ${brl(goal.targetCents)}.` : `Meta “${goal.name}” atualizada.`);
          }} />
      )}
    </section>
  );
}

function GoalForm({ goal, onClose, onSave }: { goal: Goal | null; onClose: () => void; onSave: (g: Goal, isNew: boolean) => void }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? centsToInput(goal.targetCents) : "");
  const [saved, setSaved] = useState(goal ? centsToInput(goal.savedCents) : "0,00");
  const [monthly, setMonthly] = useState(goal ? centsToInput(goal.monthlyCents) : "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const errs: Record<string, string> = {};
    const targetCents = parseMoney(target);
    const savedCents = parseMoney(saved || "0");
    const monthlyCents = parseMoney(monthly || "0");
    if (!name.trim()) errs.name = "Dê um nome para a meta, ex.: Viagem para Porto Seguro.";
    if (targetCents === null || targetCents <= 0) errs.target = "Informe o valor alvo, ex.: 6.500,00.";
    if (savedCents === null) errs.saved = "Valor já guardado inválido. Use o formato 1.234,56.";
    if (monthlyCents === null) errs.monthly = "Aporte mensal inválido. Use o formato 400,00.";
    setErrors(errs);
    if (Object.keys(errs).length || targetCents === null || savedCents === null || monthlyCents === null) return;
    onSave({
      id: goal?.id ?? uid(), name: name.trim(), targetCents, savedCents, monthlyCents,
      deposits: goal?.deposits ?? [],
    }, !goal);
  }
  const err = (k: string) => errors[k] ? <span role="alert" className="mt-1 block text-sm font-medium text-[var(--danger)]">{errors[k]}</span> : null;

  return (
    <Modal title={goal ? "Editar meta" : "Nova meta"} onClose={onClose}>
      <div className="space-y-4">
        <label className="block text-sm font-semibold">Nome da meta
          <input {...FIELDS.saveState.state.goals.name} aria-label="Nome da meta" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Reserva de emergência" className={inputCls} />
          {err("name")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">Valor alvo (R$)
            <input aria-label="Valor alvo da meta em reais" inputMode="decimal" value={target}
              onChange={(e) => setTarget(e.target.value)} placeholder="Ex.: 6.500,00" className={inputCls} />
            {err("target")}
          </label>
          <label className="block text-sm font-semibold">Já guardado (R$)
            <input aria-label="Valor já guardado em reais" inputMode="decimal" value={saved}
              onChange={(e) => setSaved(e.target.value)} placeholder="Ex.: 2.100,00" className={inputCls} />
            {err("saved")}
          </label>
        </div>
        <label className="block text-sm font-semibold">Aporte mensal planejado (R$)
          <input aria-label="Aporte mensal planejado em reais" inputMode="decimal" value={monthly}
            onChange={(e) => setMonthly(e.target.value)} placeholder="Ex.: 400,00" className={inputCls} />
          {err("monthly")}
          <span className="mt-1 block text-sm font-normal text-[var(--dim)]">Usado para prever quando vocês concluem a meta. Pode deixar zero.</span>
        </label>
        <div className="flex gap-2 pt-1">
          <button onClick={submit} className={`${btnPrimary} flex-1 py-3`}>
            <Check className="h-5 w-5" aria-hidden /> {goal ? "Salvar alterações" : "Criar meta"}
          </button>
          <button onClick={onClose} className={btnGhost}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}

function PersonalizarTab({ state, update, toast, onRestore, restoring }: TabProps & { onRestore: () => void; restoring: boolean }) {
  const s = state.settings;
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [baseError, setBaseError] = useState("");
  function patch(p: Partial<State["settings"]>, msg?: string) {
    update({ ...state, settings: { ...s, ...p } }, msg);
  }
  function fullLink(): string | null {
    const base = s.publicBaseUrl.trim();
    if (!base) return null;
    const params = new URLSearchParams();
    if (s.personA.name.trim()) params.set("nome1", s.personA.name.trim());
    if (s.personB.name.trim()) params.set("nome2", s.personB.name.trim());
    if (s.city.trim()) params.set("cidade", s.city.trim());
    params.set("cor", s.theme);
    return `${base}${base.includes("?") ? "&" : "?"}${params.toString()}`;
  }
  async function copyLink() {
    const link = fullLink();
    if (!link) { setBaseError("Preencha o link público base primeiro — sem ele, não copio só os parâmetros."); toast("Falta o link público base para gerar o link completo."); return; }
    setBaseError("");
    toast(await copyText(link) ? "Link personalizado completo copiado." : "Não consegui copiar automaticamente.");
  }
  const casalLabel = s.personA.name.trim() && s.personB.name.trim()
    ? `${s.personA.name.trim()} e ${s.personB.name.trim()}`
    : "vocês";
  const approachMsg = `Oi! Tudo bem? Eu monto um mini app de gastos do casal para casais aqui de ${s.city.trim() || "nossa cidade"} — vocês veem quanto entrou, quanto saiu, as contas que vencem na semana e o app calcula o acerto do mês sem planilha e sem discussão. Posso te mostrar uma demonstração rapidinha, sem compromisso?`;
  async function copyApproach() {
    toast(await copyText(approachMsg) ? "Mensagem de abordagem copiada (sem link e sem preço)." : "Não consegui copiar automaticamente.");
  }
  async function copyDemoMsg() {
    const link = fullLink();
    const msg = link
      ? `Oi! Como combinamos, segue a demonstração do Gastos do Casal feita para ${casalLabel}: ${link}\n\nDá uma olhada no resumo do mês, no acerto calculado e nas metas. Me conta o que achou!`
      : `Oi! Como combinamos, segue a demonstração do Gastos do Casal feita para ${casalLabel}. Dá uma olhada no resumo do mês, no acerto calculado e nas metas. Me conta o que achou!`;
    toast(await copyText(msg) ? (link ? "Mensagem com link completo copiada." : "Mensagem copiada sem link (preencha o link base para incluir).") : "Não consegui copiar automaticamente.");
  }

  return (
    <section className="mt-4 space-y-4">
      <div>
        <h2 className="font-display text-xl font-extrabold">Personalizar para demonstrar</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Deixe a demo com a cara do casal prospectado antes de gravar ou enviar. Também aceita parâmetros de URL: <code>?nome1=…&amp;nome2=…&amp;cidade=…&amp;cor=petroleo</code>.</p>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-sm font-semibold">Nome da primeira pessoa
              <input {...FIELDS.saveState.state.settings.personA.name} aria-label="Nome da primeira pessoa"
                value={s.personA.name} placeholder="Ex.: Marina"
                onChange={(e) => patch({ personA: { ...s.personA, name: e.target.value } })} className={inputCls} />
            </label>
            <MoneyField key={`renda-a-${s.personA.incomeCents}`} label={`Renda mensal de ${pname(state, "A")} (R$)`}
              ariaLabel={`Renda mensal de ${pname(state, "A")} em reais`} cents={s.personA.incomeCents}
              onCommit={(c) => patch({ personA: { ...s.personA, incomeCents: c } }, `Renda de ${pname(state, "A")} atualizada. A divisão proporcional foi recalculada.`)} />
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-semibold">Nome da segunda pessoa
              <input {...FIELDS.saveState.state.settings.personB.name} aria-label="Nome da segunda pessoa"
                value={s.personB.name} placeholder="Ex.: Rafael"
                onChange={(e) => patch({ personB: { ...s.personB, name: e.target.value } })} className={inputCls} />
            </label>
            <MoneyField key={`renda-b-${s.personB.incomeCents}`} label={`Renda mensal de ${pname(state, "B")} (R$)`}
              ariaLabel={`Renda mensal de ${pname(state, "B")} em reais`} cents={s.personB.incomeCents}
              onCommit={(c) => patch({ personB: { ...s.personB, incomeCents: c } }, `Renda de ${pname(state, "B")} atualizada. A divisão proporcional foi recalculada.`)} />
          </div>
          <label className="block text-sm font-semibold">Cidade
            <input {...FIELDS.saveState.state.settings.city} aria-label="Cidade"
              value={s.city} placeholder="Ex.: Montes Claros"
              onChange={(e) => patch({ city: e.target.value })} className={inputCls} />
          </label>
        </div>
        <p className="mt-4 text-sm font-semibold">Cor do app (1 clique)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(THEMES).map(([key, t]) => (
            <button key={key} aria-label={`Usar cor ${t.label}`} aria-pressed={s.theme === key}
              onClick={() => patch({ theme: key }, `Cor ${t.label} aplicada.`)}
              className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold ring-2 ${s.theme === key ? "ring-[var(--text)]" : "ring-[var(--border)]"}`}>
              <span className="h-5 w-5 rounded-full" style={{ backgroundColor: t.accent }} aria-hidden /> {t.label}
            </button>
          ))}
        </div>
        <button className={`${btnGhost} mt-5`}
          onClick={() => patch({
            personA: { ...s.personA, name: "" },
            personB: { ...s.personB, name: "" },
            city: "",
          }, "Personalização limpa para o próximo prospect (link base e cor mantidos).")}>
          Próximo prospect (limpar nomes e cidade)
        </button>
      </Card>

      <Card>
        <h3 className="font-display font-extrabold">Link público e mensagens</h3>
        <label className="mt-3 block text-sm font-semibold">Link público base (opcional)
          <input {...FIELDS.saveState.state.settings.publicBaseUrl} aria-label="Link público base"
            value={s.publicBaseUrl} placeholder="Cole aqui o link público desta demo"
            onChange={(e) => patch({ publicBaseUrl: e.target.value })} className={inputCls} />
        </label>
        {baseError && <p role="alert" className="mt-2 text-sm font-medium text-[var(--danger)]">{baseError}</p>}
        <p className="mt-2 break-all text-sm text-[var(--dim)]">
          {fullLink() ? `Link completo: ${fullLink()}` : "Sem link base, nenhum link é copiado — só as mensagens de texto."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={copyLink} className={btnPrimary}><Link2 className="h-5 w-5" aria-hidden /> Copiar link personalizado</button>
          <button onClick={copyApproach} className={btnGhost}><MessageCircle className="h-5 w-5" aria-hidden /> Copiar abordagem (pedir permissão)</button>
          <button onClick={copyDemoMsg} className={btnGhost}><MessageCircle className="h-5 w-5" aria-hidden /> Copiar mensagem com a demo</button>
        </div>
        <div className="mt-4 rounded-2xl bg-[var(--bg)] p-3 text-sm ring-1 ring-[var(--border)]">
          <p className="flex items-center gap-1.5 font-semibold"><Copy className="h-4 w-4" aria-hidden /> Abordagem</p>
          <p className="mt-1 break-words text-[var(--dim)]">{approachMsg}</p>
        </div>
      </Card>

      <Card>
        <h3 className="font-display font-extrabold">Demonstração</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">Volta tudo para os dados fictícios de exemplo (casal, lançamentos, contas, orçamentos e metas).</p>
        {confirmRestore
          ? <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={restoring} onClick={() => { onRestore(); setConfirmRestore(false); }}
                className="rounded-full bg-[var(--danger)] px-4 py-2.5 font-semibold text-white">
                {restoring ? "Restaurando…" : "Confirmar: restaurar demo"}
              </button>
              <button onClick={() => setConfirmRestore(false)} className={btnGhost}>Cancelar</button>
            </div>
          : <button onClick={() => setConfirmRestore(true)} className={`${btnGhost} mt-3`}>
              <RotateCcw className="h-5 w-5" aria-hidden /> Restaurar demo
            </button>}
      </Card>
    </section>
  );
}
