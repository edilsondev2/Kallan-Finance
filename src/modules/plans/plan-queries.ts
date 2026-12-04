import { queryOptions } from "@tanstack/react-query";
import { getMyPlan } from "./plans.functions";

export const myPlanOptions = (userId: string) =>
  queryOptions({ queryKey: ["my-plan", userId], queryFn: () => getMyPlan(), staleTime: 30_000, enabled: !!userId });
