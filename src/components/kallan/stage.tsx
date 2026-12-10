import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { welcomePhotos } from "@/modules/auth/welcome-photos";
import { cn } from "@/lib/utils";
import { useDarkBackdrop } from "@/lib/use-dark-backdrop";

const PHOTOS = welcomePhotos.map(photo => photo.src);

/**
 * Backdrop for the sign-up flow (welcome, auth, onboarding, reset password).
 * Always dark (.k-dark). The same lifestyle photos as the welcome cover, blurred and slowly cross-fading (pure CSS),
 * under a neutral shade, film grain and a vignette. Forms sit directly on it, without a card around them.
 */
export function AuthStage({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDarkBackdrop();

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const onMove = (e: PointerEvent) => {
      el.style.setProperty("--mx", `${e.clientX}px`);
      el.style.setProperty("--my", `${e.clientY}px`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div ref={ref} className={cn("k-stage k-dark", className)}>
      <div className="k-stage-bg" aria-hidden="true">
        {PHOTOS.map((src, i) => (
          <img key={src} src={src} alt="" className="k-bgp" style={{ "--i": i } as CSSProperties} decoding="async" />
        ))}
        <div className="k-bgp-shade" />
        <div className="k-bgl-grain" />
        <div className="k-stage-glow" />
        <div className="k-stage-vig" />
      </div>
      {children}
    </div>
  );
}
