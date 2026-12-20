import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Header used by the Kallan assistant screens (agents, connections, reports): back link, glowing icon, title, short text. */
export function IaHero({ icon: Icon, eyebrow, title, text, children, className }: { icon: LucideIcon; eyebrow: string; title: string; text: string; children?: ReactNode; className?: string }) {
  return (
    <header className={cn("relative mb-8 overflow-hidden rounded-3xl border border-border bg-surface p-5 animate-rise md:p-8", className)}>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-primary/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-primary/10 blur-3xl" />
      <Link to="/inicio" className="press relative mb-5 inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-background/40 px-3 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Início
      </Link>
      <div className="relative flex items-start gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30 shadow-[0_0_32px_-6px] shadow-primary/50"><Icon className="size-7" /></span>
        <div className="min-w-0">
          <p className="text-label text-primary">{eyebrow}</p>
          <h1 className="mt-1 text-2xl font-semibold leading-tight md:text-3xl">{title}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{text}</p>
        </div>
      </div>
      {children && <div className="relative mt-5">{children}</div>}
    </header>
  );
}
