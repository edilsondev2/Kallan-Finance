import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KallanGlyph } from '@/components/kallan/logo';
import portrait from '@/assets/welcome-professional.jpg.asset.json';
import business from '@/assets/welcome-business.jpg.asset.json';
import together from '@/assets/welcome-together.jpg.asset.json';

/** Three full-bleed photos. To swap a photo, change its import above (keep people in dark violet tones to match the brand). */
const slides = [
  { image: portrait.url, alt: 'Mulher sorrindo em um ambiente de trabalho', title: 'Seu dinheiro organizado, sem complicação', position: 'portrait' },
  { image: business.url, alt: 'Duas empreendedoras planejando juntas', title: 'Conecte seus bancos e veja tudo em um só lugar', position: 'business' },
  { image: together.url, alt: 'Pessoas trabalhando e trocando ideias', title: 'Entenda seus gastos com a Kallan Intelligence', position: 'together' },
] as const;

/**
 * Story style cover: progress bars on top (each fills while its photo is shown), tap the left/right side or swipe to move,
 * press and hold to pause. `action`/`secondary` are the bottom buttons; `onContinue` is the returning-client variant.
 */
export function WelcomeCarousel({ action, secondary, onContinue }: { action?: React.ReactNode; secondary?: React.ReactNode; onContinue?: (() => void) | undefined }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const start = useRef<number | null>(null);
  const slide = slides[active] ?? slides[0];
  const move = (delta: number) => setActive(i => (i + delta + slides.length) % slides.length);
  return <section className={`k-dark k-welcome${paused ? ' is-paused' : ''}`} aria-roledescription="carrossel" aria-label="Bem-vindo ao Kallan Finance"
    onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerCancel={() => setPaused(false)} onPointerLeave={() => setPaused(false)}
    onTouchStart={e => { start.current = e.touches[0]?.clientX ?? null; }}
    onTouchEnd={e => { const x = e.changedTouches[0]?.clientX; if (start.current !== null && x !== undefined && Math.abs(x - start.current) > 55) move(x < start.current ? 1 : -1); start.current = null; }}
    onKeyDown={e => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); }}>
    <div className="k-welcome-photos" aria-hidden="true">{slides.map((s, i) => <img key={s.image} src={s.image} alt="" className={`k-welcome-photo ${s.position} ${i === active ? 'is-active' : ''}`} fetchPriority={i === 0 ? 'high' : 'auto'} />)}</div>
    <div className="k-welcome-grade" aria-hidden="true" />
    <div className="k-welcome-shade" aria-hidden="true" />
    <div className="k-welcome-inner">
      <div className="k-welcome-bars" aria-hidden="true">{slides.map((s, i) => <span key={s.image} className={`k-welcome-bar ${i < active ? 'done' : ''} ${i === active ? 'is-active' : ''}`}><i key={i === active ? `a${active}` : `i${i}`} onAnimationEnd={i === active ? () => move(1) : undefined} /></span>)}</div>
      <button type="button" className="k-welcome-tap prev" aria-label="Foto anterior" onClick={() => move(-1)} />
      <button type="button" className="k-welcome-tap next" aria-label="Próxima foto" onClick={() => move(1)} />
      <div className="k-welcome-brand"><KallanGlyph /><span>Kallan Finance</span></div>
      <div key={active} className="k-welcome-copy" aria-live="polite">
        <h1>{slide.title}</h1>
        <p className="sr-only">{slide.alt}</p>
      </div>
      <div className="k-welcome-actions">
        {onContinue ? <Button variant="hero" size="lg" className="k-welcome-cta" onClick={onContinue}>Acessar minhas finanças <ArrowRight /></Button> : action}
        {secondary}
      </div>
    </div>
  </section>;
}
