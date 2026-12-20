import { Briefcase, ChartNoAxesCombined, FolderKanban, Gift, Home, Landmark, Plug, Receipt, Sparkles, Target, UserRound, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type NavItem = { to: string; label: string; icon: LucideIcon };

/** Main areas. On mobile the first four sit in the tab bar (Kallan has the centre button); Perfil is the avatar. */
export const PRIMARY_NAV: NavItem[] = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/carteira", label: "Patrimônio", icon: ChartNoAxesCombined },
  { to: "/movimentacoes", label: "Gastos", icon: Receipt },
  { to: "/metas", label: "Plano", icon: Target },
  { to: "/perfil", label: "Perfil", icon: UserRound },
];

/** Secondary areas, shown in the desktop sidebar. */
export const MORE_NAV: NavItem[] = [
  { to: "/desejos", label: "Desejos", icon: Gift },
  { to: "/projetos", label: "Projetos", icon: FolderKanban },
  { to: "/inteligencia", label: "Diagnósticos", icon: Sparkles },
  { to: "/negocios", label: "Negócios", icon: Briefcase },
  { to: "/comunidade", label: "Comunidade", icon: Users },
  { to: "/open-finance", label: "Open Finance", icon: Landmark },
  { to: "/integracoes", label: "Integrações", icon: Plug },
];
