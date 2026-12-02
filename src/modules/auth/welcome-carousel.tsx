import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KallanGlyph } from '@/components/kallan/logo';
import { KallanOrb } from '@/components/kallan/orb';

/** Identity scenes (no stock photos): the Kallan orb with abstract floating cards that illustrate each message. */
const slides = [
  { id: 'organizado', alt: 'Cartões abstratos de saldo e metas ao redor do orbe da Kallan', title: 'Seu dinheiro organizado, sem complicação', position: 'portrait' },
  { id: 'conectar', alt: 'Cartões abstratos de bancos conectados ao redor do orbe da Kallan', title: 'Conecte seus bancos e veja tudo em um só lugar', position: 'business' },
  { id: 'inteligencia', alt: 'Gráfico abstrato de gastos ao redor do orbe da Kallan', title: 'Entenda seus gastos com a Kallan Intelligence', position: 'together' },
] as const;

function Art({ id }: { id: (typeof slides)[number]['id'] }) {
  return (
    <div className={`k-wa k-wa-${id}`}>
      <KallanOrb size={150} state="idle" />
      {id === 'organizado' && (<>
        <span className="k-wa-chip c1"><i className="dot" /><b>Saldo</b><u style={{ width: '70%' }} /></span>
        <span className="k-wa-chip c2"><i className="dot two" /><b>Metas</b><u style={{ width: '45%' }} /></span>
        <span className="k-wa-chip c3"><i className="dot" /><b>A vencer</b><u style={{ width: '30%' }} /></span>
      </>)}
      {id === 'conectar' && (<>
        <span className="k-wa-ring r1" /><span className="k-wa-ring r2" /><span className="k-wa-ring r3" />
        <span className="k-wa-node n1" /><span className="k-wa-node n2" /><span className="k-wa-node n3" /><span className="k-wa-node n4" />
      </>)}
      {id === 'inteligencia' && (
        <span className="k-wa-chart" aria-hidden="true">
          {[38, 62, 48, 80, 56, 92].map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 0.08}s` }} />)}
        </span>
      )}
    </div>
  );
}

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
    <div className="k-welcome-art" aria-hidden="true"><Art key={slide.id} id={slide.id} /></div>
    <div className="k-welcome-shade" aria-hidden="true" />
    <div className="k-welcome-inner">
      <div className="k-welcome-bars" aria-hidden="true">{slides.map((s, i) => <span key={s.id} className={`k-welcome-bar ${i < active ? 'done' : ''} ${i === active ? 'is-active' : ''}`}><i key={i === active ? `a${active}` : `i${i}`} onAnimationEnd={i === active ? () => move(1) : undefined} /></span>)}</div>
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
