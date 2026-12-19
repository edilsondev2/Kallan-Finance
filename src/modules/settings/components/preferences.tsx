import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { EyeOff, Bell, ChevronDown, FlaskConical, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Page, PageHeader } from '@/components/kallan/page';
import { Switch } from '@/components/ui/switch';
import { useUserId } from '@/modules/auth/auth-context';
import { cn } from '@/lib/utils';
import { useUpdateSettings } from '../queries';
import { useTheme, type ThemePref } from '../theme';
import { accountPanelOptions } from '../panel-queries';
import { PrivacyControls } from './privacy-controls';
function Fold({title,icon:Icon,children}:{title:string;icon:typeof ShieldCheck;children:React.ReactNode}){
 return <details className="group max-w-xl border-b border-border">
  <summary className="flex cursor-pointer list-none items-center gap-3 py-4 text-sm [&::-webkit-details-marker]:hidden"><Icon className="size-5 text-primary"/>{title}<ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180"/></summary>
  <div className="pb-5">{children}</div>
 </details>;
}
export function PreferencesSections(){const userId=useUserId();const {data}=useSuspenseQuery(accountPanelOptions(userId));const update=useUpdateSettings();const qc=useQueryClient();const [theme,setTheme]=useTheme();
 const themes:{value:ThemePref;label:string}[]=[{value:'auto',label:'Automático'},{value:'light',label:'Claro'},{value:'dark',label:'Escuro'}];
 const items=[{key:'hide_values',label:'Ocultar valores',text:'Privacidade para seus saldos e registros.',icon:EyeOff},{key:'notify_insights',label:'Avisos financeiros',text:'Sua preferência para notificações de análises.',icon:Bell},{key:'notify_community',label:'Avisos da comunidade',text:'Sua preferência para novidades da comunidade.',icon:Bell}] as const;
 return <><Fold title="Preferências" icon={SlidersHorizontal}><section><p className="mb-2 text-sm font-semibold">Aparência</p><div className="surface-card p-4"><p className="text-sm font-medium">Tema do aplicativo</p><p className="mt-1 text-xs text-muted-foreground">Automático segue o claro ou escuro do seu aparelho.</p><div role="radiogroup" aria-label="Tema" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">{themes.map(t=><button key={t.value} type="button" role="radio" aria-checked={theme===t.value} onClick={()=>setTheme(t.value)} className={cn("press rounded-xl px-2 py-2.5 text-[13px] font-semibold",theme===t.value?"bg-surface text-foreground shadow-sm":"text-muted-foreground")}>{t.label}</button>)}</div></div></section><section className="mt-6"><p className="mb-1 text-sm font-semibold">Avisos e privacidade</p>{items.map(i=><div key={i.key} className="flex items-center gap-4 border-b border-border py-5"><i.icon className="size-5 shrink-0 text-primary"/><div className="min-w-0 flex-1"><label htmlFor={i.key} className="text-sm font-medium">{i.label}</label><p className="mt-1 text-xs text-muted-foreground">{i.text}</p></div><Switch id={i.key} checked={data.settings[i.key]} disabled={update.isPending} onCheckedChange={async checked=>{try{await update.mutateAsync({[i.key]:checked});await qc.invalidateQueries({queryKey:['account-panel']});}catch{toast.error('Não foi possível salvar a preferência.');}}}/></div>)}</section></Fold><Fold title="Privacidade e meus dados" icon={ShieldCheck}><p className="mb-4 text-xs leading-relaxed text-muted-foreground">O Kallan Finance não guarda nem movimenta seu dinheiro. Conexões bancárias dependem de consentimento oficial e são somente para leitura.</p><PrivacyControls/></Fold></>;
}
export function PreferencesPage(){return <Page><PageHeader title="Configurações" eyebrow="Do seu jeito"/><PreferencesSections/></Page>;}
