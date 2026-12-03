import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserId } from "@/modules/auth/auth-context";

/**
 * Monthly budget per category (table `category_budgets`, protected by RLS per user).
 * If the table does not exist yet (migration not applied) the feature reports `available: false` and the app hides it.
 */
type Row = { category_id: string; monthly_limit: number | string };
type Res<T> = Promise<{ data: T | null; error: { code?: string; message?: string } | null }>;
type Db = {
  from: (t: string) => {
    select: (c: string) => Res<Row[]>;
    upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Res<unknown>;
    delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Res<unknown> } };
  };
};
const db = () => supabase as unknown as Db;
const MISSING = new Set(["42P01", "PGRST205", "PGRST200"]);

export type Budgets = { available: boolean; byCategory: Record<string, number> };

export function useBudgets() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["category-budgets", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<Budgets> => {
      const { data, error } = await db().from("category_budgets").select("category_id, monthly_limit");
      if (error) {
        if (error.code && MISSING.has(error.code)) return { available: false, byCategory: {} };
        throw new Error("Não foi possível carregar os orçamentos.");
      }
      const byCategory: Record<string, number> = {};
      for (const r of data ?? []) byCategory[r.category_id] = Number(r.monthly_limit);
      return { available: true, byCategory };
    },
  });
}

export function useSetBudget() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, limit }: { categoryId: string; limit: number | null }) => {
      if (limit === null || !(limit > 0)) {
        const r = await db().from("category_budgets").delete().eq("user_id", userId).eq("category_id", categoryId);
        if (r.error) throw new Error("Não foi possível remover o limite.");
        return;
      }
      const r = await db().from("category_budgets").upsert({ user_id: userId, category_id: categoryId, monthly_limit: Math.round(limit * 100) / 100 }, { onConflict: "user_id,category_id" });
      if (r.error) throw new Error("Não foi possível salvar o limite.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["category-budgets", userId] }),
  });
}
