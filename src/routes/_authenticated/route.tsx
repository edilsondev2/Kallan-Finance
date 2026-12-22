import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getIdentity } from "@/modules/account/identity.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Local session read: no network round trip on every navigation (server functions still verify the token).
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw redirect({ to: "/auth" });
    return { user: data.session.user };
  },
  component: Shell,
});

/** Sign-up leaves the CPF in user_metadata; the first signed-in visit lets the server move it to the locked (server-only) place. */
function Shell() {
  const { user } = Route.useRouteContext();
  const pending = !!(user.user_metadata as Record<string, unknown> | undefined)?.["signup_cpf"];
  useEffect(() => {
    if (!pending) return;
    void getIdentity().then(() => supabase.auth.refreshSession()).catch(() => undefined);
  }, [pending]);
  return <Outlet />;
}
