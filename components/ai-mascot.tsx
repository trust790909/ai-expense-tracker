"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

export function AiMascot({ parallax = false, className = "" }: { parallax?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!parallax) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function paint() {
      frame = 0;
      const node = ref.current;
      if (!node) return;
      const top = node.getBoundingClientRect().top + window.scrollY;
      const offset = motion.matches ? 0 : Math.min(14, Math.max(-14, (window.scrollY - top + 180) * 0.045));
      node.style.setProperty("--mascot-shift", `${offset}px`);
    }
    function schedule() { if (!frame) frame = window.requestAnimationFrame(paint); }
    window.addEventListener("scroll", schedule, { passive: true });
    motion.addEventListener("change", schedule);
    paint();
    return () => { window.removeEventListener("scroll", schedule); motion.removeEventListener("change", schedule); window.cancelAnimationFrame(frame); };
  }, [parallax]);
  return <div ref={ref} className={`ai-mascot ${className}`} aria-hidden="true"><Image src="/brand/cloud-mascot.webp" width={132} height={120} alt="" sizes="132px" className="mascot-image" /><span className="mascot-sparkle sparkle-one">✦</span><span className="mascot-sparkle sparkle-two">✦</span></div>;
}
