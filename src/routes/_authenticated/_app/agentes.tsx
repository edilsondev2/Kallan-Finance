import { createFileRoute } from "@tanstack/react-router";
import { AgentsPage } from "@/modules/intelligence/agents-page";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/agentes")({
  head: () => pageHead("Agentes", "Escolha o jeito de a Kallan responder: mesmo assistente, estilos diferentes."),
  component: AgentsPage,
});
