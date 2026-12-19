import { createFileRoute } from "@tanstack/react-router";
import { ConnectionsPage } from "@/modules/connections/connections-page";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/integracoes")({
  head: () => pageHead("Integrações", "Conexões futuras com outros apps; o que ainda não existe aparece como em breve."),
  component: ConnectionsPage,
});
