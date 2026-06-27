"use client";

import React, { useEffect, useRef } from "react";

interface FishSchoolBackgroundProps {
  className?: string;
  /** Color de los peces. Por defecto azul acero de la marca. */
  color?: string;
  /** Color del velo de estela (debe casar con el fondo de la sección). */
  fadeColor?: string;
  /** Opacidad del velo (0–1). Más bajo = estelas más largas. Default 0.16 */
  trailOpacity?: number;
  /** Nº de peces. Default 220 */
  count?: number;
  /** Multiplicador de velocidad. Default 1 */
  speed?: number;
}

/**
 * Banco de peces: campo de flujo (flow field) cuyas partículas son pececillos
 * que nadan juntos siguiendo una "corriente" y se apartan del cursor.
 * Adaptado a la marca (azul acero sobre azul marino). Canvas 2D (sin WebGL).
 * Se pausa fuera de viewport y respeta prefers-reduced-motion.
 */
export default function FishSchoolBackground({
  className = "",
  color = "#5e8cb5",
  fadeColor = "14, 26, 43", // navy --color-base en RGB
  trailOpacity = 0.18,
  count = 150,
  speed = 0.85,
}: FishSchoolBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let raf = 0;
    let visible = true;
    const mouse = { x: -1000, y: -1000 };

    class Fish {
      x = Math.random() * width;
      y = Math.random() * height;
      vx = 0;
      vy = 0;
      age = Math.random() * 200;
      life = Math.random() * 220 + 120;
      size = Math.random() * 1.6 + 1.4;

      reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.age = 0;
        this.life = Math.random() * 220 + 120;
      }

      update() {
        // Corriente común (flow field) -> el banco nada junto
        const angle = (Math.cos(this.x * 0.0045) + Math.sin(this.y * 0.0045)) * Math.PI;
        this.vx += Math.cos(angle) * 0.18 * speed;
        this.vy += Math.sin(angle) * 0.18 * speed;

        // Huida del cursor (los peces se apartan)
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const R = 150;
        if (dist < R) {
          const f = (R - dist) / R;
          this.vx -= dx * f * 0.06;
          this.vy -= dy * f * 0.06;
        }

        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.94;
        this.vy *= 0.94;

        this.age++;
        if (this.age > this.life) this.reset();
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
      }

      draw(c: CanvasRenderingContext2D) {
        const sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const ang = sp > 0.05 ? Math.atan2(this.vy, this.vx) : 0;
        const alpha = 1 - Math.abs(this.age / this.life - 0.5) * 2;
        const s = this.size;
        c.save();
        c.translate(this.x, this.y);
        c.rotate(ang);
        c.globalAlpha = Math.max(0, alpha);
        c.fillStyle = color;
        // Silueta de pececillo: cuerpo (triángulo) + cola
        c.beginPath();
        c.moveTo(2.4 * s, 0);
        c.lineTo(-1.6 * s, 1.5 * s);
        c.lineTo(-0.8 * s, 0);
        c.lineTo(-1.6 * s, -1.5 * s);
        c.closePath();
        c.fill();
        // cola
        c.beginPath();
        c.moveTo(-1.6 * s, 0);
        c.lineTo(-3 * s, 1.4 * s);
        c.lineTo(-3 * s, -1.4 * s);
        c.closePath();
        c.fill();
        c.restore();
      }
    }

    let fishes: Fish[] = [];

    const init = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = container.clientWidth;
      height = container.clientHeight;
      canvas.width = Math.max(1, width * dpr);
      canvas.height = Math.max(1, height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fishes = [];
      // Menos peces en pantallas pequeñas (rendimiento móvil)
      const cap = width < 768 ? 90 : width < 1024 ? 130 : count;
      const n = reduce ? Math.min(70, cap) : Math.min(cap, count);
      for (let i = 0; i < n; i++) fishes.push(new Fish());
      // velo de fondo inicial (opaco) para no ver el canvas vacío
      ctx.fillStyle = `rgb(${fadeColor})`;
      ctx.fillRect(0, 0, width, height);
    };

    const frame = () => {
      ctx.fillStyle = `rgba(${fadeColor}, ${trailOpacity})`;
      ctx.fillRect(0, 0, width, height);
      for (const f of fishes) {
        f.update();
        f.draw(ctx);
      }
      ctx.globalAlpha = 1;
      if (visible) raf = requestAnimationFrame(frame);
    };

    const drawStatic = () => {
      ctx.fillStyle = `rgb(${fadeColor})`;
      ctx.fillRect(0, 0, width, height);
      for (const f of fishes) {
        f.update();
        f.draw(ctx);
      }
      ctx.globalAlpha = 1;
    };

    const start = () => {
      if (reduce) return; // estático: ya pintado
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };

    const onResize = () => init();
    const onMove = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => {
      mouse.x = -1000;
      mouse.y = -1000;
    };

    init();
    if (reduce) {
      // pinta unos fotogramas para asentar el banco y se queda estático
      for (let i = 0; i < 60; i++) drawStatic();
    } else {
      start();
    }

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start();
        else cancelAnimationFrame(raf);
      },
      { threshold: 0 }
    );
    io.observe(container);

    window.addEventListener("resize", onResize);
    container.addEventListener("mousemove", onMove);
    container.addEventListener("mouseleave", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("mouseleave", onLeave);
    };
  }, [color, fadeColor, trailOpacity, count, speed]);

  return (
    <div ref={containerRef} className={`h-full w-full overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
