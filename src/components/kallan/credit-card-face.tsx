import { Wifi } from 'lucide-react';
import { cardGradient } from '@/lib/card-style';
import { InstitutionAvatar } from './institution-avatar';
import { cn } from '@/lib/utils';

/** Visual of a credit card (only styling). `children` go on the bottom-right of the card. */
export function CreditCardFace({ institution, name, lastFour, className, children }: { institution?: string | null; name: string; lastFour?: string | null; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn('relative flex aspect-[1.7/1] w-full flex-col justify-between overflow-hidden rounded-3xl p-5 text-white shadow-xl', className)} style={{ background: cardGradient(institution ?? name) }}>
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-white/15 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-8 size-40 rounded-full bg-black/20 blur-2xl" />
      <div className="relative flex items-center justify-between">
        <span className="flex min-w-0 items-center gap-2"><InstitutionAvatar name={institution ?? name} size={28} /><b className="truncate text-sm">{institution ?? name}</b></span>
        <Wifi className="size-5 rotate-90 opacity-80" aria-hidden />
      </div>
      <div className="relative flex items-end justify-between gap-3">
        <div className="min-w-0">
          <span className="mb-2 block h-6 w-8 rounded-md bg-gradient-to-br from-amber-200 to-amber-500/80 opacity-90" aria-hidden />
          <span className="block text-lg font-semibold tracking-[0.22em]">{lastFour ? `•••• ${lastFour}` : '•••• ••••'}</span>
          <span className="mt-0.5 block truncate text-xs text-white/80">{name}</span>
        </div>
        {children}
      </div>
    </div>
  );
}
