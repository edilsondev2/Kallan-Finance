import { useCallback, useEffect, useRef, useState } from "react";

/** Minimal typing for the (vendor prefixed) Web Speech API; it is not in lib.dom. */
interface SpeechAlt { transcript: string }
interface SpeechRes { isFinal: boolean; 0: SpeechAlt }
interface SpeechEvt { resultIndex: number; results: { length: number; [i: number]: SpeechRes } }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SpeechEvt) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onstart: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionCtor = new () => Recognition;

const ctor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export type SpeechError = "denied" | "no-speech" | "no-mic" | "network" | "unsupported" | "failed";

/**
 * Voice input via the browser's speech recognition (pt-BR). The browser vendor's service transcribes the audio.
 * Pauses end the capture by themselves; the final text is delivered once through `onFinal`. `cancel` discards it.
 */
export function useSpeechInput({ onFinal, onError, lang = "pt-BR" }: { onFinal: (text: string) => void; onError?: (e: SpeechError) => void; lang?: string }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const rec = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const discard = useRef(false);
  const failed = useRef(false);
  const cb = useRef({ onFinal, onError });
  cb.current = { onFinal, onError };
  const supported = ctor() !== null;

  const start = useCallback(() => {
    const C = ctor();
    if (!C) { cb.current.onError?.("unsupported"); return; }
    if (rec.current) return;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    const r = new C();
    r.lang = lang; r.continuous = false; r.interimResults = true; r.maxAlternatives = 1;
    finalText.current = ""; discard.current = false; failed.current = false;
    r.onstart = () => { setListening(true); setInterim(""); try { navigator.vibrate?.(12); } catch { /* ignore */ } };
    r.onresult = (e) => {
      let fin = ""; let tmp = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res) continue;
        if (res.isFinal) fin += res[0].transcript; else tmp += res[0].transcript;
      }
      finalText.current = fin;
      setInterim((fin + " " + tmp).trim());
    };
    r.onerror = (e) => {
      failed.current = true;
      const map: Record<string, SpeechError> = { "not-allowed": "denied", "service-not-allowed": "denied", "no-speech": "no-speech", "audio-capture": "no-mic", network: "network" };
      if (e.error !== "aborted") cb.current.onError?.(map[e.error] ?? "failed");
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      const text = (finalText.current || "").trim();
      setInterim("");
      if (!discard.current && !failed.current && text) { try { navigator.vibrate?.([8, 40, 8]); } catch { /* ignore */ } cb.current.onFinal(text); }
      else if (!discard.current && !failed.current) cb.current.onError?.("no-speech");
    };
    rec.current = r;
    try { r.start(); } catch { rec.current = null; cb.current.onError?.("failed"); }
  }, [lang]);

  /** Detaches and aborts the current recognizer right away, so a new start() is never swallowed by a stale one. */
  const dropCurrent = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    if (r) {
      const h = r as unknown as Record<string, unknown>;
      h["onresult"] = h["onerror"] = h["onend"] = h["onstart"] = null;
      try { r.abort(); } catch { /* ignore */ }
    }
    setListening(false);
    setInterim("");
  }, []);
  /** Ends the capture now; the text heard so far is still sent. */
  const stop = useCallback(() => { rec.current?.stop(); }, []);
  /** Ends the capture and throws the text away. */
  const cancel = useCallback(() => { discard.current = true; dropCurrent(); }, [dropCurrent]);

  useEffect(() => () => { discard.current = true; dropCurrent(); }, [dropCurrent]);

  return { supported, listening, interim, start, stop, cancel };
}
