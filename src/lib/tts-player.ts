/** One reusable <audio> element: unlocked by a tap once, then free to play AI speech later (mobile browsers require this). */
let el: HTMLAudioElement | null = null;
let release: (() => void) | null = null;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

export function unlockAudio() {
  if (typeof Audio === 'undefined') return;
  if (!el) el = new Audio();
  el.src = SILENT;
  void el.play().catch(() => undefined);
}

export function stopAudio() {
  try { el?.pause(); } catch { /* ignore */ }
  release?.();
}

/** Plays one clip and resolves when it ends, fails, or is stopped. Resolves true only if it played to the end. */
export function playAudio(base64: string, mime: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') { resolve(false); return; }
    if (!el) el = new Audio();
    const a = el;
    let done = false;
    const finish = (ok: boolean) => { if (done) return; done = true; a.onended = a.onerror = null; release = null; resolve(ok); };
    release = () => finish(false);
    a.onended = () => finish(true);
    a.onerror = () => finish(false);
    a.src = `data:${mime};base64,${base64}`;
    a.play().catch(() => finish(false));
  });
}
