import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { CategoryIcon, categoryColor } from "@/components/kallan/category-icon";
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
  const initialCents = initial["amount"] !== undefined ? String(Math.round(Number(initial["amount"]) * 100)) : "";
  const [digits, setDigits] = useState(/^\d+$/.test(initialCents) && initialCents !== "0" ? initialCents : "");
  const inputRef = useRef<HTMLInputElement>(null);
  // Focus the amount once the dialog has settled, without letting the browser scroll or re-centre the page.
  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 250);
    return () => window.clearTimeout(t);
  }, []);
  const cents = Number(digits || "0");
  const shown = (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const options = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const type = simple ? kind : startType;
  const direction = simple ? (kind === "income" ? "in" : "out") : str(initial["direction"], "out");
  const picked = options.find((c) => c.id === cat);

  return (
    <div
      className="k-qa"
      onMouseDown={(e) => { if ((e.target as HTMLElement).closest("button")) e.preventDefault(); }}
      onClick={(e) => { if ((e.target as HTMLElement).closest("button") && !(e.target as HTMLElement).closest(".k-qa-more")) inputRef.current?.focus({ preventScroll: true }); }}
    >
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
      <input type="hidden" name="amount" value={(cents / 100).toFixed(2)} />
      <div className={cn("k-qa-amount", kind === "income" ? "in" : "out", cents === 0 && "empty")} onClick={() => inputRef.current?.focus()}>
        <span className="k-qa-cur">R$</span>
        <span key={digits.length} className="k-qa-num" aria-hidden="true">{shown}</span>
        <i className="k-qa-caret" aria-hidden="true" />
        <input ref={inputRef} className="k-qa-hid" inputMode="numeric" pattern="[0-9]*" autoComplete="off" aria-label="Valor em reais" required value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11))} />
      </div>
      <input className="k-qa-desc" name="description" placeholder={picked ? `Descrição (opcional) — ${picked.name}` : "Descrição (opcional)"} defaultValue={str(initial["description"])} maxLength={140} aria-label="Descrição" />
      {options.length > 0 && (
        <div className="k-qa-cats" role="group" aria-label="Categoria">
          {options.map((c, idx) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} style={{ "--cc": categoryColor(c.color), "--i": idx } as CSSProperties} className={cn("k-qa-cat", cat === c.id && "on")} onClick={() => setCat(cat === c.id ? "" : c.id)}>
              <CategoryIcon icon={c.icon} color={c.color} className="k-qa-ico" />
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
