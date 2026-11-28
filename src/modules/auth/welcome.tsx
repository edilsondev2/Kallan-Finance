import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from './auth-context';
import { WelcomeCarousel } from './welcome-carousel';
export function WelcomePage() {
  const { user } = useAuth();
  return <WelcomeCarousel action={<Button variant="hero" size="lg" className="k-welcome-cta" asChild>{user ? <Link to="/inicio" onClick={() => { try { sessionStorage.setItem("kf-intro", "splash"); } catch { /* ignore */ } }}>Acessar minhas finanças <ArrowRight /></Link> : <Link to="/auth" search={{ mode: 'entrar' }}>Entrar ou criar conta</Link>}</Button>} secondary={!user && <Button variant="ghost" className="k-welcome-register" asChild><Link to="/auth" search={{ mode: 'criar' }}>Ainda não tem conta? <span>Criar conta</span></Link></Button>} />;
}
