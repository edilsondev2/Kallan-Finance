import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "@/components/kallan/category-icon";
import type { Category } from "../types";

type Initial = Record<string, unknown>;
const str = (v: unknown, d = "") => (v === undefined || v === null ? d : String(v));
const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Short "new record" form: pick Saída/Entrada, type the amount, tap a category. Everything else has a sensible default. */
export function QuickTxFields({ initial, categories, today }: { initial: Initial; categories: Category[]; today: string }) {
  const startType = str(initial["type"], "expense");
  const simple = startType === "income" || startType === "expense";
  const [kind, setKind] = useState<"income" | "expense">(startType === "income" ? "income" : "expense");
  const [cat, setCat] = useState(str(initial["category_id"]));
  const [date, setDate] = useState(str(initial["occurred_on"], today));
  const [more, setMore] = useState(Boolean(initial["notes"]));
  const options = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const type = simple ? kind : startType;
  const direction = simple ? (kind === "income" ? "in" : "out") : str(initial["direction"], "out");
  const picked = options.find((c) => c.id === cat);

  return (
    <div className="k-qa">
      {simple && (
        <div className="k-qa-seg" role="tablist" aria-label="Tipo">
          <button type="button" role="tab" aria-selected={kind === "expense"} className={kind === "expense" ? "on out" : ""} onClick={() => { setKind("expense"); setCat(""); }}>Saída</button>
          <button type="button" role="tab" aria-selected={kind === "income"} className={kind === "income" ? "on in" : ""} onClick={() => { setKind("income"); setCat(""); }}>Entrada</button>
        </div>
      )}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="category_id" value={cat} />
      <input type="hidden" name="institution_name" value={str(initial["institution_name"])} />
      <input type="hidden" name="occurred_on" value={date} />
      <label className="k-qa-amount">
        <span>R$</span>
        <input name="amount" inputMode="decimal" autoComplete="off" placeholder="0,00" required defaultValue={initial["amount"] !== undefined ? str(initial["amount"]).replace(".", ",") : ""} aria-label="Valor" autoFocus />
      </label>
      <input className="k-qa-desc" name="description" placeholder={picked ? `Descrição (opcional) — ${picked.name}` : "Descrição (opcional)"} defaultValue={str(initial["description"])} maxLength={140} aria-label="Descrição" />
      {options.length > 0 && (
        <div className="k-qa-cats" role="group" aria-label="Categoria">
          {options.map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} className={cn("k-qa-cat", cat === c.id && "on")} onClick={() => setCat(cat === c.id ? "" : c.id)}>
              <CategoryIcon icon={c.icon} color={c.color} className="size-11 rounded-2xl" />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="k-qa-dates" role="group" aria-label="Data">
        <button type="button" className={date === today ? "on" : ""} onClick={() => setDate(today)}>Hoje</button>
        <button type="button" className={date === shift(today, -1) ? "on" : ""} onClick={() => setDate(shift(today, -1))}>Ontem</button>
        <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Outra data" />
      </div>
      {more ? (
        <input className="k-qa-desc" name="notes" placeholder="Observação" defaultValue={str(initial["notes"])} maxLength={500} aria-label="Observação" />
      ) : (
        <>
          <input type="hidden" name="notes" value="" />
          <button type="button" className="k-qa-more" onClick={() => setMore(true)}>+ Observação</button>
        </>
      )}
    </div>
  );
}
