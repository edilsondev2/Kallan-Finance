import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Transactions } from "@/modules/finance/components/transactions";
import { financeQueryOptions } from "@/modules/finance/queries";
import { FinanceError, FinanceNotFound, FinancePending } from "@/modules/finance/components/route-states";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/movimentacoes")({
  validateSearch: z.object({ q:z.coerce.string().optional(), category:z.coerce.string().optional(), type:z.coerce.string().optional(), from:z.coerce.string().optional(), until:z.coerce.string().optional(), institution:z.coerce.string().optional(), min:z.coerce.string().optional(), max:z.coerce.string().optional() }),
  head: () => pageHead("Movimentações", "Pesquise entradas, saídas e registros por data, valor, categoria e instituição."),
  loader: ({ context }) => context.queryClient.ensureQueryData(financeQueryOptions(context.user.id)),
  errorComponent: FinanceError,
  notFoundComponent: FinanceNotFound,
  pendingComponent: FinancePending,
  component: MovimentacoesPage,
});

function MovimentacoesPage() {
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return <Transactions filters={filters} onFilter={patch => void navigate({search:previous=>({...previous,...patch}),replace:true,viewTransition:false})}/>;
}
