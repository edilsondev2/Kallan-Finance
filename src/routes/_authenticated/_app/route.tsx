import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/kallan/app-shell";
import { useAutoRefresh } from "@/modules/open-finance/use-auto-refresh";

const onboarded = new Set<string>();

export const Route = createFileRoute("/_authenticated/_app")({
  beforeLoad: async ({ context }) => {
    if (onboarded.has(context.user.id)) return; // checked once per session, not on every tab change
    const { data, error } = await supabase
      .from("user_settings")
      .select("onboarding_completed")
      .eq("user_id", context.user.id)
      .maybeSingle();
    if (error) return; // a transient failure must not lock the user out; the next navigation checks again
    // No settings row yet = brand new account: onboarding first.
    if (!data || !data.onboarding_completed) throw redirect({ to: "/onboarding" });
    onboarded.add(context.user.id);
  },
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  useAutoRefresh(user.id);
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
