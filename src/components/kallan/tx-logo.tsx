import type { ReactNode } from "react";
import { User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/modules/finance/types";
import { InstitutionAvatar } from "./institution-avatar";
import { MerchantLogo, merchantDomain } from "./merchant-logo";

const PIX_LIKE = /(^|[^a-z])(pix|ted|doc)([^a-z]|$)/i;
export const isPixLike = (tx: Pick<Transaction, "description" | "type">) => tx.type === "transfer" || PIX_LIKE.test(tx.description);

/** The person/company on the other side of the money, when the description names a known brand; otherwise a neutral "person" badge. */
function Counterparty({ description, size, fallback }: { description: string; size: number; fallback?: ReactNode }) {
  const generic = (
    <span className="grid shrink-0 place-items-center rounded-xl bg-surface-2 text-muted-foreground" style={{ width: size, height: size }} aria-hidden="true">
      {fallback ?? <User style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  );
  return merchantDomain(description) ? <MerchantLogo description={description} size={size} fallback={generic} /> : generic;
}

/**
 * Logo(s) that make a movement recognizable at a glance:
 * - Pix/TED/transfer: your institution and the other side, in the order the money moved;
 * - boleto, shop, utility: the brand when known, otherwise your institution;
 * - nothing known: the given fallback icon.
 */
export function TxLogo({ tx, size = 40, fallback }: { tx: Pick<Transaction, "description" | "type" | "direction" | "institution_name">; size?: number; fallback: ReactNode }) {
  const mine = tx.institution_name?.trim() || null;
  const brand = merchantDomain(tx.description);
  const mineNode = mine ? <InstitutionAvatar name={mine} size={size} /> : null;

  if (isPixLike(tx) && (mine || brand)) {
    const other = <Counterparty description={tx.description} size={size} />;
    const [a, b] = tx.direction === "in" ? [other, mineNode] : [mineNode, other];
    return (
      <span className="relative flex shrink-0 items-center" style={{ width: size * 1.55, height: size }} aria-hidden="true">
        {a && <span className={cn("absolute left-0 top-0 overflow-hidden rounded-xl ring-2 ring-background")} style={{ width: size, height: size }}>{a}</span>}
        {b && <span className={cn("absolute right-0 top-0 overflow-hidden rounded-xl ring-2 ring-background")} style={{ width: size, height: size }}>{b}</span>}
      </span>
    );
  }
  if (brand) return <MerchantLogo description={tx.description} size={size} fallback={mineNode ?? fallback} />;
  return mineNode ? <span className="shrink-0 overflow-hidden rounded-xl" style={{ width: size, height: size }}>{mineNode}</span> : <>{fallback}</>;
}
