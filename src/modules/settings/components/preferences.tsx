import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { EyeOff, Bell, FlaskConical, ShieldCheck } from 'lucide-react';
import { Page, PageHeader, SectionTitle } from '@/components/kallan/page';
import { Switch } from '@/components/ui/switch';
import { useUserId } from '@/modules/auth/auth-context';
import { cn } from '@/lib/utils';
import { useUpdateSettings } from '../queries';
import { useTheme, type ThemePref } from '../theme';
import { accountPanelOptions } from '../panel-queries';
import { PrivacyControls } from './privacy-controls';
import { AgentPicker } from './agent-picker';
export function PreferencesSections(){const userId=useUserId();const {data}=useSuspenseQuery(accountPanelOptions(userId));const update=useUpdateSettings();const qc=useQueryClient();const [theme,setTheme]=useTheme();
 const themes:{value:ThemePref;label:string}[]=[{value:'auto',label:'Automático'},{value:'light',label:'Claro'},{value:'dark',label:'Escuro'}];
 const items=[{key:'hide_values',label:'Ocultar valores',text:'Privacidade para seus saldos e registros.',icon:EyeOff},{key:'notify_insights',label:'Avisos financeiros',text:'Sua preferência para notificações de análises.',icon:Bell},{key:'notify_community',label:'Avisos da comunidade',text:'Sua preferência para novidades da comunidade.',icon:Bell}] as const;
 return <><section className="max-w-xl"><SectionTitle title="Aparência"/><div className="surface-card p-4"><p className="text-sm font-medium">Tema do aplicativo</p><p className="mt-1 text-xs text-muted-foreground">Automático segue o claro ou escuro do seu aparelho.</p><div role="radiogroup" aria-label="Tema" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">{themes.map(t=><button key={t.value} type="button" role="radio" aria-checked={theme===t.value} onClick={()=>setTheme(t.value)} className={cn("press rounded-xl px-2 py-2.5 text-[13px] font-semibold",theme===t.value?"bg-surface text-foreground shadow-sm":"text-muted-foreground")}>{t.label}</button>)}</div></div></section><AgentPicker/><section className="mt-8 max-w-xl"><SectionTitle title="Preferências"/>{items.map(i=><div key={i.key} className="flex items-center gap-4 border-b border-border py-5"><i.icon className="size-5 shrink-0 text-primary"/><div className="min-w-0 flex-1"><label htmlFor={i.key} className="text-sm font-medium">{i.label}</label><p className="mt-1 text-xs text-muted-foreground">{i.text}</p></div><Switch id={i.key} checked={data.settings[i.key]} disabled={update.isPending} onCheckedChange={async checked=>{try{await update.mutateAsync({[i.key]:checked});await qc.invalidateQueries({queryKey:['account-panel']});}catch{toast.error('Não foi possível salvar a preferência.');}}}/></div>)}</section><section className="mt-8 max-w-xl border-t border-border pt-6"><ShieldCheck className="mb-3 size-6 text-primary"/><h2 className="font-semibold">Seus dados, sua privacidade</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">O Kallan Finance não guarda nem movimenta seu dinheiro. Conexões bancárias dependem de consentimento oficial e serão somente para leitura.</p><p className="mt-4 text-xs text-muted-foreground">Plano gratuito · Sem cobranças</p></section><PrivacyControls/></>;
}
export function PreferencesPage(){return <Page><PageHeader title="Configurações" eyebrow="Do seu jeito"/><PreferencesSections/></Page>;}
