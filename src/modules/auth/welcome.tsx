import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from './auth-context';
import { supabase } from '@/integrations/supabase/client';
import { WelcomeCarousel } from './welcome-carousel';
import { useLaunchSplash } from '@/components/kallan/launch-splash';

export function WelcomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { launch } = useLaunchSplash();

  const open = () => {
    // Entering dismisses the return cover for the rest of this browser session.
    try { sessionStorage.setItem('kf-intro', '1'); } catch { /* no persistent browser storage */ }
    // The stored session is read directly: the auth context may not be ready yet right after opening the app, which sent logged-in people to the login screen first.
    launch(async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await navigate({ to: '/inicio' });
      else await navigate({ to: '/auth', search: { mode: 'entrar' } });
    });
  };

  return <WelcomeCarousel
    action={<Button variant="hero" size="lg" className="k-welcome-cta" onClick={open}>Acessar conta <ArrowRight /></Button>}
    secondary={!user && <Button variant="ghost" className="k-welcome-register" asChild><Link to="/auth" search={{ mode: 'criar' }}>Ainda não tem conta? <span>Criar conta</span></Link></Button>}
  />;
}
