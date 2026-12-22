import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useUserId } from "@/modules/auth/auth-context";
import { getAiMemory, updateAiMemory, type AiMemoryView } from "@/modules/intelligence/memory.functions";

/** What Kallan IA remembers about the person. They can see it, remove items, turn learning off or erase everything. */
export function MemoryPanel() {
  const userId = useUserId();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ai-memory", userId], queryFn: () => getAiMemory(), enabled: !!userId, staleTime: 30_000 });
  const [busy, setBusy] = useState(false);
  async function change(input: { on?: boolean; forget?: number; forgetAll?: boolean }, ok: string) {
    setBusy(true);
    try {
      const v: AiMemoryView = await updateAiMemory({ data: input });
      qc.setQueryData(["ai-memory", userId], v);
      toast(ok);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível atualizar agora.");
    } finally { setBusy(false); }
  }
  const m = q.data;
  return (
    <div className="k-mem">
      <p className="k-mem-intro"><Brain aria-hidden="true" /> A Kallan aprende com as suas conversas (seus objetivos, seu jeito de falar, o que você mais pergunta) para responder cada vez mais do seu jeito. Só você vê isso, e dá para apagar quando quiser. Nunca guardamos senhas, documentos, contas ou dados de saúde.</p>
      <label className="k-mem-switch">
        <span><b>Aprender com as conversas</b><small>{m?.on === false ? "Desligado: a Kallan não guarda nada novo." : "Ligado"}</small></span>
        <input type="checkbox" checked={m?.on !== false} disabled={busy || !m} onChange={(e) => void change({ on: e.target.checked }, e.target.checked ? "Aprendizado ligado." : "Aprendizado desligado.")} />
      </label>
      {q.isLoading ? <p className="k-mem-empty">Carregando…</p> : q.isError ? <p className="k-mem-empty">Não foi possível carregar a memória agora.</p> : m && m.facts.length ? (
        <ul className="k-mem-list">
          {m.facts.map((f) => (
            <li key={f.i}><span>{f.t}</span><button type="button" aria-label={`Esquecer: ${f.t}`} disabled={busy} onClick={() => void change({ forget: f.i }, "Esquecido.")}><Trash2 /></button></li>
          ))}
        </ul>
      ) : <p className="k-mem-empty">Ainda não guardei nada sobre você. Conforme a gente conversa, o que for importante aparece aqui.</p>}
      {m && (m.facts.length > 0 || m.answers > 0) && (
        <button type="button" className="k-mem-clear" disabled={busy} onClick={() => { if (window.confirm("Apagar tudo o que a Kallan aprendeu sobre você?")) void change({ forgetAll: true }, "Memória apagada."); }}>Apagar toda a memória</button>
      )}
    </div>
  );
}
