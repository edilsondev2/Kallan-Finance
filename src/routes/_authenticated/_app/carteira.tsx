import { createFileRoute } from "@tanstack/react-router";
import { NetWorthPage } from "@/modules/finance/components/networth";
import { financeQueryOptions } from "@/modules/finance/queries";
import { FinanceError, FinanceNotFound, FinancePending } from "@/modules/finance/components/route-states";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/carteira")({
  head: () => pageHead("Patrimônio", "Patrimônio, investimentos, fluxo de caixa, contas e cartões em um só lugar."),
  loader: ({ context }) => context.queryClient.ensureQueryData(financeQueryOptions(context.user.id)),
  errorComponent: FinanceError,
  notFoundComponent: FinanceNotFound,
  pendingComponent: FinancePending,
  component: NetWorthPage,
});
