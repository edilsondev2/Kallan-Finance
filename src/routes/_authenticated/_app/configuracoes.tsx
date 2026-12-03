import { createFileRoute, redirect } from "@tanstack/react-router";

/** Settings now live inside the profile screen. */
export const Route = createFileRoute("/_authenticated/_app/configuracoes")({
  beforeLoad: () => {
    throw redirect({ to: "/perfil", replace: true });
  },
});
