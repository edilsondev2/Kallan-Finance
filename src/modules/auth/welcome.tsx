import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from './auth-context';
import { WelcomeCarousel } from './welcome-carousel';
import { useLaunchSplash } from '@/components/kallan/launch-splash';

export function WelcomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const { launch } = useLaunchSplash();

  const open = () => {
    // Entering dismisses the return cover for the rest of this browser session.
    try { sessionStorage.setItem('kf-intro', '1'); } catch { /* no persistent browser storage */ }
    // Load the destination while the K is playing, so the screen is ready when the animation fades.
    if (user) void router.preloadRoute({ to: '/inicio' }).catch(() => undefined);
    launch(() => (user ? navigate({ to: '/inicio' }) : navigate({ to: '/auth', search: { mode: 'entrar' } })));
  };

  return <WelcomeCarousel
    action={<Button variant="hero" size="lg" className="k-welcome-cta" onClick={open}>Acessar conta <ArrowRight /></Button>}
    secondary={!user && <Button variant="ghost" className="k-welcome-register" asChild><Link to="/auth" search={{ mode: 'criar' }}>Ainda não tem conta? <span>Criar conta</span></Link></Button>}
  />;
}
