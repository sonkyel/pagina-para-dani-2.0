"use client";

import { useEffect, useRef } from "react";

/** Cursor personalizado (pez coral + estela). Solo en punteros finos; respeta reduce-motion. */
export function CustomCursor() {
  const fishRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Dispositivos táctiles puros no disparan mousemove: detectamos el ratón
    // por el primer movimiento real, sin depender de matchMedia (poco fiable
    // en portátiles táctiles donde el puntero primario es "coarse").
    const fish = fishRef.current!;
    const ring = ringRef.current!;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let rx = mx;
    let ry = my;
    let scale = 1;
    let angle = 0; // ángulo objetivo del pez (rad)
    let curAngle = 0; // ángulo suavizado
    let active = false;
    let raf = 0;

    const activate = () => {
      if (active) return;
      active = true;
      document.documentElement.classList.add("has-cursor");
      fish.style.opacity = "1";
      ring.style.opacity = "1";
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - mx;
      const dy = e.clientY - my;
      if (dx * dx + dy * dy > 4) angle = Math.atan2(dy, dx);
      mx = e.clientX;
      my = e.clientY;
      activate();
    };
    const onOver = (e: MouseEvent) => {
      const el = (e.target as HTMLElement)?.closest("a, button, input, textarea, select, [data-cursor]");
      ring.classList.toggle("hover", !!el);
      scale = el ? 1.6 : 1;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mouseover", onOver, { passive: true });

    let curScale = 1;
    function loop() {
      // Estela: anillo que sigue con retardo
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;
      curScale += (scale - curScale) * 0.2;
      ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%) scale(${curScale})`;

      // Pez: en la punta, girando hacia la dirección del movimiento
      // suavizado angular por el camino más corto
      let diff = angle - curAngle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      curAngle += diff * 0.2;
      // si nada hacia la izquierda, voltea en vertical para no ir boca abajo
      const flip = Math.abs(Math.atan2(Math.sin(curAngle), Math.cos(curAngle))) > Math.PI / 2 ? -1 : 1;
      fish.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%) rotate(${curAngle}rad) scaleY(${flip})`;
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseover", onOver);
      document.documentElement.classList.remove("has-cursor");
    };
  }, []);

  return (
    <>
      <div ref={ringRef} className="cursor-ring" style={{ opacity: 0 }} aria-hidden="true" />
      <div ref={fishRef} className="cursor-fish" style={{ opacity: 0 }} aria-hidden="true">
        <svg viewBox="0 0 26 18" width="30" height="20" aria-hidden="true">
          {/* cola */}
          <path d="M7 9 L1 4.5 L1 13.5 Z" fill="#e2725b" stroke="#efece3" strokeWidth="0.8" strokeLinejoin="round" />
          {/* cuerpo (mira a la derecha) */}
          <path d="M6.5 9 C8 3.8 19 3.8 22.5 9 C19 14.2 8 14.2 6.5 9 Z" fill="#e2725b" stroke="#efece3" strokeWidth="0.8" strokeLinejoin="round" />
          {/* ojo */}
          <circle cx="18.5" cy="7.8" r="1.25" fill="#0a0a0b" />
        </svg>
      </div>
    </>
  );
}
