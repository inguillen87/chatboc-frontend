import React from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { useMovimientoReducido } from "@/hooks/useMovimientoReducido";

const TONOS = {
  azul: "hsl(var(--primary))", verde: "#0d9488", violeta: "#7c3aed", ambar: "#d97706",
} as const;

/**
 * A landing section that eases in the first time it is scrolled into view, with a soft
 * wash of colour behind it so the page changes mood as it goes down. People who ask for
 * less motion get the section as it is.
 */
export function ScrollReveal({ children, tono, lado = "izquierda" }: {
  children: React.ReactNode; tono?: keyof typeof TONOS; lado?: "izquierda" | "derecha";
}) {
  const sinMovimiento = useMovimientoReducido();
  const fondo = tono ? <div aria-hidden="true" className={`pointer-events-none absolute top-1/4 -z-10 h-72 w-72 rounded-full opacity-[0.13] blur-3xl ${lado === "izquierda" ? "-left-20" : "-right-20"}`}
    style={{ backgroundColor: TONOS[tono] }} /> : null;
  const ref = React.useRef<HTMLDivElement>(null);
  // Where the browser cannot observe visibility, the section is simply shown.
  const [visto, setVisto] = React.useState(typeof IntersectionObserver === "undefined");
  React.useEffect(() => {
    if (visto || !ref.current || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisto(true); observer.disconnect(); } }, { threshold: 0.12 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visto]);
  if (sinMovimiento) return <div className="relative isolate overflow-x-clip">{fondo}{children}</div>;
  return <div ref={ref} className="relative isolate overflow-x-clip">
    {fondo}
    <motion.div initial={false} animate={visto ? { opacity: 1, y: 0 } : { opacity: 0, y: 36 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>
  </div>;
}

/** A thin bar under the top edge that fills as the page is read. Decorative: hidden from assistive tech. */
export function ScrollProgress() {
  const sinMovimiento = useMovimientoReducido();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, restDelta: 0.001 });
  if (sinMovimiento) return null;
  return <motion.div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] origin-left"
    style={{ scaleX, background: "linear-gradient(90deg, hsl(var(--primary)), #0d9488, #7c3aed)" }} />;
}
