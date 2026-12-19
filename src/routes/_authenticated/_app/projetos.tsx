import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage } from "@/modules/planning/components/projects";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/_app/projetos")({
  head: () => pageHead("Projetos", "Organize objetivos maiores com valor, prazo e etapas."),
  component: ProjectsPage,
});
