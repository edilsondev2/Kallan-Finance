import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Pause, X } from "lucide-react";
import { toast } from "sonner";
import { useSpeechInput, type SpeechError } from "@/lib/use-speech-input";
import { playAudio, stopAudio } from "@/lib/tts-player";
import { speakKallan } from "@/modules/intelligence/ai.functions";
import { KallanOrb, type OrbState } from "./orb";

export type VoiceBot = { id: number; text: string } | null;
type Phase = "listening" | "thinking" | "speaking" | "paused";

const ERRORS: Record<SpeechError, string> = {
  denied: "Permita o uso do microfone nas configurações do navegador para conversar por voz.",
  "no-speech": "Não consegui te ouvir. Toque no círculo para falar.",
  "no-mic": "Não encontrei um microfone neste aparelho.",
  network: "Sem conexão com o serviço de voz. Tente de novo.",
  unsupported: "Este navegador não permite conversar por voz.",
  failed: "Não foi possível usar o microfone agora.",
};

const isTouch = () => typeof navigator !== "undefined" && (navigator.maxTouchPoints > 0 || /iPad|iPhone|iPod|Android/i.test(navigator.userAgent));

/** Splits a reply into short sentences-chunks: long utterances get cut off by some browsers. */
function chunk(text: string, max = 170): string[] {
  const parts = text.match(/[^.!?\n]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.length + p.length < max) out[out.length - 1] = `${last} ${p}`;
    else out.push(p);
  }
  return out;
}

function pickVoice(): SpeechSynthesisVoice | null {
  try {
    const all = window.speechSynthesis.getVoices();
    return all.find((v) => /pt[-_]BR/i.test(v.lang) && /google|luciana|francisca|microsoft/i.test(v.name)) ?? all.find((v) => /pt[-_]BR/i.test(v.lang)) ?? all.find((v) => /^pt/i.test(v.lang)) ?? null;
  } catch { return null; }
}

/**
 * Hands-free conversation: listen → the assistant consults → it answers out loud → listens again.
 * The purple light at the bottom pulses with the voice (real microphone level on desktop; a voice-shaped pulse on phones,
 * where opening the microphone twice could break the recognition).
 */
export function VoiceMode({ ask, thinkingLabel, lastBot, onClose }: { ask: (q: string) => boolean | void; thinkingLabel: string | null; lastBot: VoiceBot; onClose: () => void }) {
  const [phase, setPhaseState] = useState<Phase>("listening");
  const [question, setQuestion] = useState("");
  const [hint, setHint] = useState("");
  const phaseRef = useRef<Phase>("listening");
  const rootRef = useRef<HTMLDivElement>(null);
  const bump = useRef(0);
  const silent = useRef(0);
  const gen = useRef(0);
  const seen = useRef<number>(lastBot?.id ?? -1);
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);

  const speechRef = useRef<ReturnType<typeof useSpeechInput> | null>(null);
  const speech = useSpeechInput({
    onFinal: (t) => {
      silent.current = 0;
      setHint("");
      setQuestion(t.slice(0, 200));
      setPhase("thinking");
      if (ask(t.slice(0, 200)) === false) { window.setTimeout(() => { if (phaseRef.current === "thinking") begin(); }, 600); }
    },
    onError: (e) => {
      if (e === "no-speech") {
        silent.current += 1;
        if (silent.current < 2 && phaseRef.current === "listening") { window.setTimeout(() => { if (phaseRef.current === "listening") speechRef.current?.start(); }, 250); return; }
        setPhase("paused"); setHint(ERRORS["no-speech"]); return;
      }
      toast(ERRORS[e]);
      setPhase("paused"); setHint(ERRORS[e]);
    },
  });
  speechRef.current = speech;

  const begin = useCallback(() => { setHint(""); setPhase("listening"); speechRef.current?.start(); }, [setPhase]);

  const stopSpeaking = useCallback(() => { gen.current += 1; stopAudio(); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }, []);

  const speakBrowser = useCallback((text: string) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) { begin(); return; }
    stopSpeaking();
    const my = gen.current;
    const parts = chunk(text);
    let i = 0;
    const next = () => {
      if (gen.current !== my) return;
      const part = parts[i++];
      if (part === undefined) { if (phaseRef.current === "speaking") begin(); return; }
      const u = new SpeechSynthesisUtterance(part);
      u.lang = "pt-BR"; u.rate = 1.04; u.pitch = 1;
      const v = pickVoice(); if (v) u.voice = v;
      u.onboundary = () => { bump.current = 1; };
      u.onend = next;
      u.onerror = () => { if (gen.current === my && phaseRef.current === "speaking") begin(); };
      synth.speak(u);
    };
    next();
  }, [begin, stopSpeaking]);

  /** AI voice first (natural, expressive); the browser voice only if the AI voice is unavailable. */
  const speak = useCallback((text: string) => {
    stopSpeaking();
    const my = gen.current;
    const parts = chunk(text, 260).slice(0, 4);
    const reqs = parts.map((p) => speakKallan({ data: { text: p.slice(0, 650) } }).then((v) => ({ v, err: "" }), (e: unknown) => ({ v: null, err: e instanceof Error ? e.message : "erro" })));
    void (async () => {
      let first = true;
      for (const r of reqs) {
        const { v, err } = await r;
        if (gen.current !== my) return;
        if (!v) { if (first) { toast(`${err} Usando a voz do aparelho.`); speakBrowser(text); return; } break; }
        first = false;
        const ok = await playAudio(v.audio, v.mime);
        if (gen.current !== my) return;
        if (!ok) break;
      }
      if (gen.current === my && phaseRef.current === "speaking") begin();
    })();
  }, [begin, speakBrowser, stopSpeaking]);

  // First turn: start listening as soon as the screen opens.
  useEffect(() => {
    begin();
    return () => { gen.current += 1; stopAudio(); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } };
  }, [begin]);

  // A new answer arrived while we were waiting for it: say it out loud.
  useEffect(() => {
    if (!lastBot || lastBot.id === seen.current) return;
    seen.current = lastBot.id;
    if (phaseRef.current !== "thinking") return;
    setPhase("speaking");
    speak(lastBot.text);
  }, [lastBot, setPhase, speak]);

  useEffect(() => { bump.current = 1; }, [speech.interim]);

  // The light: one animation-frame loop writes --lvl (0..1) straight onto the element, no React re-renders.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.style.setProperty("--lvl", "0.3"); return; }
    let alive = true; let raf = 0; let lvl = 0;
    let stream: MediaStream | undefined; let ctx: AudioContext | undefined; let analyser: AnalyserNode | undefined; let buf: Uint8Array<ArrayBuffer> | undefined;
    if (!isTouch() && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; ctx = new AudioContext();
        analyser = ctx.createAnalyser(); analyser.fftSize = 512;
        ctx.createMediaStreamSource(s).connect(analyser);
        buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }).catch(() => undefined);
    }
    const loop = (t: number) => {
      if (!alive) return;
      bump.current *= 0.92;
      const p = phaseRef.current;
      let target = 0.06;
      if (p === "listening") {
        if (analyser && buf) {
          analyser.getByteTimeDomainData(buf);
          let sum = 0; for (let i = 0; i < buf.length; i++) { const d = ((buf[i] ?? 128) - 128) / 128; sum += d * d; }
          target = Math.min(1, 0.12 + Math.sqrt(sum / buf.length) * 7);
        } else target = 0.14 + 0.07 * Math.sin(t / 420) + bump.current * 0.55;
      } else if (p === "thinking") target = 0.2 + 0.1 * Math.sin(t / 520);
      else if (p === "speaking") target = 0.28 + 0.2 * Math.abs(Math.sin(t / 190)) + bump.current * 0.35;
      lvl += (target - lvl) * 0.16;
      el.style.setProperty("--lvl", lvl.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); void ctx?.close().catch(() => undefined); };
  }, []);

  const tap = () => {
    if (phase === "speaking") { stopSpeaking(); silent.current = 0; begin(); }
    else if (phase === "listening") speech.stop();
    else if (phase === "paused") { silent.current = 0; begin(); }
  };
  const togglePause = () => {
    if (phase === "paused") { silent.current = 0; begin(); return; }
    stopSpeaking(); speech.cancel(); setHint("Conversa em pausa."); setPhase("paused");
  };

  const orb: OrbState = phase === "listening" ? "listening" : phase === "thinking" ? "thinking" : phase === "speaking" ? "speaking" : "idle";
  const status = phase === "listening" ? "Ouvindo…" : phase === "thinking" ? `${thinkingLabel ?? "Consultando suas informações"}…` : phase === "speaking" ? "Falando…" : "Toque para falar";
  const caption = phase === "listening" ? speech.interim || "Pode falar, estou ouvindo." : phase === "thinking" ? `“${question}”` : phase === "speaking" ? (lastBot?.text ?? "") : hint;

  return (
    <div ref={rootRef} className="k-vm" data-phase={phase} role="dialog" aria-modal="true" aria-label="Conversa por voz com a Kallan">
      <div className="k-vm-glow" aria-hidden="true" />
      <button type="button" className="k-vm-x" onClick={onClose} aria-label="Encerrar conversa por voz"><X /></button>
      <div className="k-vm-stage">
        <button type="button" className="k-vm-orb" onClick={tap} aria-label={phase === "speaking" ? "Interromper e falar" : phase === "listening" ? "Enviar o que falei" : "Falar"}>
          <KallanOrb size={168} state={orb} glyph />
        </button>
        <p className="k-vm-status" role="status" aria-live="polite">{status}</p>
        <p key={phase} className="k-vm-text">{caption}</p>
        <p className="k-vm-ai">Voz gerada por IA</p>
      </div>
      <div className="k-vm-foot">
        <button type="button" className="k-vm-ctl" onClick={togglePause} aria-label={phase === "paused" ? "Retomar conversa" : "Pausar conversa"}>
          {phase === "paused" ? <Mic /> : <Pause />}
        </button>
      </div>
    </div>
  );
}
