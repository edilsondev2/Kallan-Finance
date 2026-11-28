import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KallanGlyph } from '@/components/kallan/logo';
import portrait from '@/assets/welcome-professional.jpg.asset.json';
import business from '@/assets/welcome-business.jpg.asset.json';
import together from '@/assets/welcome-together.jpg.asset.json';

const slides = [
  { image: portrait.url, alt: 'Mulher sorrindo em um ambiente de trabalho', lines: ['Seu dinheiro.', 'Seu negócio.'], accent: 'Seu próximo passo.', description: 'Organize suas finanças e abra espaço para o que realmente importa.', position: 'portrait' },
  { image: business.url, alt: 'Duas empreendedoras planejando juntas', lines: ['Suas ideias.', 'Seus objetivos.'], accent: 'Novos caminhos.', description: 'Mais clareza para planejar hoje e construir o seu amanhã.', position: 'business' },
  { image: together.url, alt: 'Pessoas trabalhando e trocando ideias', lines: ['Sua história.', 'Suas conquistas.'], accent: 'Um novo capítulo.', description: 'Cada escolha conta. Continue de onde parou, no seu ritmo.', position: 'together' },
] as const;

export function WelcomeCarousel({ action, secondary, onContinue }: { action?: React.ReactNode; secondary?: React.ReactNode; onContinue?: (() => void) | undefined }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const start = useRef<number | null>(null);
  const slide = slides[active] ?? slides[0];
  function move(delta: number) { setActive(i => (i + delta + slides.length) % slides.length); }
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => { if (!document.hidden) setActive(i => (i + 1) % slides.length); }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, active]);
  return <section className="k-dark k-welcome" aria-roledescription="carrossel" aria-label="Bem-vindo ao Kallan Finance"
    onTouchStart={e => { start.current = e.touches[0]?.clientX ?? null; }}
    onTouchEnd={e => { const x = e.changedTouches[0]?.clientX; if (start.current !== null && x !== undefined && Math.abs(x - start.current) > 55) move(x < start.current ? 1 : -1); start.current = null; }}
    onKeyDown={e => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); }}>
    <div className="k-welcome-photos" aria-hidden="true">{slides.map((s, i) => <img key={s.image} src={s.image} alt="" className={`k-welcome-photo ${s.position} ${i === active ? 'is-active' : ''}`} fetchPriority={i === 0 ? 'high' : 'auto'} />)}</div>
    <div className="k-welcome-shade" />
    <div className="k-welcome-inner">
      <header className="k-welcome-header">
        <div className="k-welcome-brand"><KallanGlyph /><span><b>KALLAN</b><small>FINANCE</small></span></div>
        <div className="k-welcome-dots" role="group" aria-label="Fotos">{slides.map((s,i) => <Button key={s.image} variant="ghost" size="icon-sm" className={`k-welcome-dot ${active === i ? 'is-active' : ''}`} aria-label={`Foto ${i+1}`} aria-pressed={active === i} onClick={() => setActive(i)}><span /></Button>)}</div>
      </header>
      <div className="k-welcome-content">
        <div key={active} className="k-welcome-copy" aria-live={paused ? 'polite' : 'off'}>
          <p className="k-welcome-eyebrow">KALLAN FINANCE</p>
          <h1>{slide.lines.map(line => <span key={line}>{line}</span>)}<span className="k-welcome-accent">{slide.accent}</span></h1>
          <p className="k-welcome-description">{slide.description}</p>
        </div>
        <div className="k-welcome-actions">{onContinue ? <Button variant="hero" size="lg" className="k-welcome-cta" onClick={onContinue}>Acessar conta <ArrowRight /></Button> : action}{secondary}</div>
        <footer className="k-welcome-footer"><span>Seu futuro começa com você.</span><div className="flex items-center gap-1"><Button variant="ghost" size="icon-sm" aria-label="Foto anterior" title="Foto anterior" onClick={() => move(-1)}><ArrowLeft /></Button><Button variant="ghost" size="icon-sm" aria-label={paused ? 'Reproduzir carrossel' : 'Pausar carrossel'} title={paused ? 'Reproduzir' : 'Pausar'} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</Button><Button variant="ghost" size="icon-sm" aria-label="Próxima foto" title="Próxima foto" onClick={() => move(1)}><ArrowRight /></Button></div></footer>
      </div>
    </div>
  </section>;
}
