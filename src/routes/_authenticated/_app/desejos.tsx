import { createFileRoute } from "@tanstack/react-router";
import { WishesPage } from "@/modules/planning/components/wishes";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/desejos")({
  head: () => pageHead("Desejos", "Registre compras e objetivos com valor estimado, prioridade e progresso."),
  component: WishesPage,
});
