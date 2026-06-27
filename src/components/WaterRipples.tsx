"use client";

import { useEffect, useRef } from "react";

type Ripple = { x: number; y: number; t0: number };

/**
 * Estela de ondas que sigue al ratón/pez: canvas a pantalla completa,
 * dibuja anillos que se expanden y se desvanecen como agua.
 * No captura eventos; se activa con el primer movimiento de ratón y
 * detiene el rAF cuando no hay ondas vivas (coste ~0 en reposo).
 * Se desactiva con prefers-reduced-motion.
 */
export function WaterRipples() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
    };
    resize();
    window.addEventListener("resize", resize);

    const ripples: Ripple[] = [];
    const LIFE = 900; // ms de vida de cada onda
    const MAX_R = 46; // radio máximo (px)
    let lastX = 0;
    let lastY = 0;
    let seeded = false;
    let raf = 0;
    let running = false;

    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: MouseEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      if (!seeded) {
        seeded = true;
        lastX = x;
        lastY = y;
      }
      const dx = x - lastX;
      const dy = y - lastY;
      // más distancia entre ondas => menos círculos, efecto sutil
      if (dx * dx + dy * dy > 60 * 60) {
        ripples.push({ x, y, t0: performance.now() });
        if (ripples.length > 10) ripples.shift();
        lastX = x;
        lastY = y;
        start();
      }
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    function frame(now: number) {
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      ctx!.save();
      ctx!.scale(dpr, dpr);
      ctx!.globalCompositeOperation = "lighter";

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const p = (now - r.t0) / LIFE;
        if (p >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const pc = p < 0 ? 0 : p; // evita radios/alfas negativos por desfases de reloj
        const ease = 1 - Math.pow(1 - pc, 3); // easeOutCubic
        const radius = 4 + ease * MAX_R;
        const alpha = (1 - pc) * 0.09;
        // un único anillo fino y tenue (crema)
        ctx!.beginPath();
        ctx!.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx!.lineWidth = 1;
        ctx!.strokeStyle = `rgba(239,236,227,${alpha})`;
        ctx!.stroke();
      }

      ctx!.restore();

      if (ripples.length > 0) {
        raf = requestAnimationFrame(frame);
      } else {
        running = false;
        ctx!.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9990]"
    />
  );
}
