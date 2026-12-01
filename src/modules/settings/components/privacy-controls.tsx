import { useState } from 'react';
import { LegalLink } from "@/components/kallan/legal";
import { z } from 'zod';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { signOutEverywhere } from '@/modules/auth/auth-context';
import { exportMyData, deleteMyAccount } from '../privacy.functions';
import { buildReportHtml } from '../export-report';

/** LGPD controls: export everything, or erase the account for good. */
export function PrivacyControls() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [word, setWord] = useState('');

  async function doExport(kind: 'report' | 'json') {
    setBusy('export');
    try {
      const data = z.record(z.unknown()).parse(JSON.parse(await exportMyData()));
      const stamp = new Date().toISOString().slice(0, 10);
      const blob = kind === 'report' ? new Blob([buildReportHtml(data)], { type: 'text/html;charset=utf-8' }) : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: `kallan-meus-dados-${stamp}.${kind === 'report' ? 'html' : 'json'}` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success('Seus dados foram baixados.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível exportar seus dados.'); }
    finally { setBusy(null); }
  }
  async function doDelete() {
    setBusy('delete');
    try {
      await deleteMyAccount({ data: { confirm: 'EXCLUIR' } });
      toast.success('Conta excluída. Seus dados foram apagados.');
      await signOutEverywhere(qc, navigate).catch(() => { window.location.assign('/auth'); });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível excluir a conta.'); setBusy(null); }
  }

  return (
    <section className="mt-8 max-w-xl border-t border-border pt-6">
      <h2 className="font-semibold">Seus direitos sobre os dados</h2>
      <p className="mt-2 text-sm text-muted-foreground"><LegalLink doc="termos">Termos de uso</LegalLink> · <LegalLink doc="privacidade">Política de privacidade</LegalLink> · <LegalLink doc="openfinance">Consentimento Open Finance</LegalLink></p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Você pode baixar uma cópia de tudo que o Kallan guarda sobre você ou apagar sua conta definitivamente.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy !== null} onClick={() => void doExport('report')}>
          {busy === 'export' ? <Loader2 className="animate-spin" /> : <Download />} Baixar relatório legível
        </Button>
        <Button variant="ghost" disabled={busy !== null} onClick={() => void doExport('json')}>Formato técnico (JSON)</Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">O relatório abre no navegador e pode ser salvo em PDF. O JSON é a cópia completa, para outros sistemas.</p>
      {!confirming ? (
        <div className="mt-3"><Button variant="ghost" className="px-0 text-destructive" onClick={() => setConfirming(true)}><Trash2 /> Excluir minha conta</Button></div>
      ) : (
        <div role="alertdialog" aria-label="Confirmar exclusão" className="mt-4 rounded-2xl border border-destructive/40 p-4">
          <p className="text-sm font-medium text-destructive">Isso não pode ser desfeito.</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Apagamos seu perfil, contas, transações, metas, conversas e conexões bancárias, e encerramos seu acesso. Digite EXCLUIR para confirmar.</p>
          <Input className="mt-3" value={word} onChange={(e) => setWord(e.target.value)} aria-label="Digite EXCLUIR" autoCapitalize="characters" autoComplete="off" />
          <div className="mt-3 flex gap-2">
            <Button variant="destructive" disabled={word.trim() !== 'EXCLUIR' || busy !== null} onClick={() => void doDelete()}>
              {busy === 'delete' ? <Loader2 className="animate-spin" /> : <Trash2 />} Excluir definitivamente
            </Button>
            <Button variant="ghost" disabled={busy !== null} onClick={() => { setConfirming(false); setWord(''); }}>Cancelar</Button>
          </div>
        </div>
      )}
    </section>
  );
}
