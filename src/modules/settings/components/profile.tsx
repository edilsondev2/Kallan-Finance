import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Camera, Loader2, Save, LogOut, ShieldCheck, ArrowRight, Bell, Sparkles, ChevronDown, UserRound } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Page, PageHeader } from '@/components/kallan/page';
import { UserAvatar } from '@/components/kallan/user-avatar';
import { Field } from '@/components/kallan/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { signOutEverywhere, useAuth, useUserId } from '@/modules/auth/auth-context';
import { uploadImage } from '@/lib/storage';
import { useUpdateProfile } from '../queries';
import { accountPanelOptions } from '../panel-queries';
import { PreferencesSections } from './preferences';
import { PlansButton } from '@/modules/plans/subscription-section';
const schema=z.object({display_name:z.string().trim().min(2,'Informe seu nome.').max(80)});
export function ProfilePage(){
 const userId=useUserId();const {user}=useAuth();const {data}=useSuspenseQuery(accountPanelOptions(userId));const update=useUpdateProfile();const qc=useQueryClient();const navigate=useNavigate();const [uploading,setUploading]=useState(false);const [error,setError]=useState('');
 async function upload(file:File|undefined){if(!file)return;setUploading(true);setError('');try{const path=await uploadImage(userId,file,'avatars');await update.mutateAsync({avatar_url:path});await qc.invalidateQueries({queryKey:['account-panel']});toast.success('Foto atualizada.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível enviar a foto.');}finally{setUploading(false);}}
 return <Page><PageHeader title="Perfil" eyebrow="Sua conta"/><section className="mb-4 flex items-center gap-5 border-b border-border pb-6"><div className="relative"><UserAvatar name={data.profile.display_name} path={data.profile.avatar_url} className="size-20"/><label className="absolute bottom-0 right-0 flex size-8 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground" title="Alterar foto">{uploading?<Loader2 className="size-4 animate-spin"/>:<Camera className="size-4"/>}<input aria-label="Alterar foto" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={uploading} onChange={e=>void upload(e.target.files?.[0])}/></label></div><div className="min-w-0"><h2 className="break-words text-xl font-semibold">{data.profile.display_name||'Seu perfil'}</h2><p className="mt-1 truncate text-sm text-muted-foreground">{user?.email}</p><PlansButton/></div></section><details className="group max-w-xl border-b border-border"><summary className="flex cursor-pointer list-none items-center gap-3 py-4 text-sm [&::-webkit-details-marker]:hidden"><UserRound className="size-5 text-primary"/>Meus dados<ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180"/></summary><form className="space-y-5 pb-5" onSubmit={async e=>{e.preventDefault();setError('');const parsed=schema.safeParse(Object.fromEntries(new FormData(e.currentTarget).entries()));if(!parsed.success){setError(parsed.error.issues[0]?.message??'Verifique os campos.');return;}try{await update.mutateAsync(parsed.data);await qc.invalidateQueries({queryKey:['account-panel']});toast.success('Perfil salvo.');}catch{setError('Não foi possível salvar seu perfil.');}}}><Field label="Nome" htmlFor="display_name"><Input id="display_name" name="display_name" defaultValue={data.profile.display_name??''}/></Field>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={update.isPending||uploading}>{update.isPending?<Loader2 className="animate-spin"/>:<Save/>} Salvar perfil</Button></form></details><section className="max-w-xl">{([['/open-finance','Conexões e consentimentos',ShieldCheck],['/notificacoes','Notificações',Bell],['/inteligencia','Kallan Intelligence e assistente',Sparkles]] as const).map(([to,label,Icon])=><Link key={to} to={to} className="flex items-center gap-3 border-b border-border py-4 text-sm"><Icon className="size-5 text-primary"/>{label}<ArrowRight className="ml-auto size-4"/></Link>)}</section><PreferencesSections/><section className="mt-8 max-w-xl border-t border-border pt-6"><Button variant="ghost" className="px-0 text-destructive" onClick={()=>void signOutEverywhere(qc,navigate)}><LogOut/> Sair da conta</Button></section></Page>;
}
