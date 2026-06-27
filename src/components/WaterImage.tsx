"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Fondo de sección con distorsión de "agua" reactiva al ratón (WebGL).
 * - Replica `object-cover` de la imagen original.
 * - Solo activa el shader en escritorio (>=1024px), con WebGL disponible y
 *   sin prefers-reduced-motion; en otro caso muestra la imagen estática.
 * - Solo renderiza cuando la sección está visible (IntersectionObserver) y el
 *   ratón está cerca; al alejarse, la onda decae a 0 y se congela (coste 0).
 */
export function WaterImage({
  src,
  className = "",
}: {
  src: string;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [glReady, setGlReady] = useState(false);

  useEffect(() => {
    const big = window.matchMedia("(min-width: 1024px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!big || reduce) return;

    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const glOrNull = canvas.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false });
    if (!glOrNull) return;
    const gl = glOrNull;

    // ---- shaders ----
    const vsrc = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
    `;
    const fsrc = `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uCover;       // factor object-cover
      uniform vec2 uMouse;       // posición ratón en uv [0,1]
      uniform float uAspect;     // ancho/alto del lienzo
      uniform float uTime;       // segundos
      uniform float uActive;     // 0..1 intensidad
      void main(){
        vec2 d2 = (vUv - uMouse) * vec2(uAspect, 1.0);
        float d = length(d2);
        // ondas concéntricas alrededor del cursor, más amplias y visibles
        float wave = sin(d * 26.0 - uTime * 5.0) * 0.045 * uActive * exp(-d * 3.0);
        vec2 dir = d > 0.0001 ? d2 / d : vec2(0.0);
        vec2 uv = vUv + dir / vec2(uAspect, 1.0) * wave;
        vec2 texUv = 0.5 + (uv - 0.5) * uCover;
        gl_FragColor = texture2D(uTex, texUv);
      }
    `;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    // quad
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTex = gl.getUniformLocation(prog, "uTex");
    const uCover = gl.getUniformLocation(prog, "uCover");
    const uMouse = gl.getUniformLocation(prog, "uMouse");
    const uAspect = gl.getUniformLocation(prog, "uAspect");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uActive = gl.getUniformLocation(prog, "uActive");

    // textura
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([14, 26, 43, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(uTex, 0);

    let imgW = 1;
    let imgH = 1;
    let texLoaded = false;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img.onload = () => {
      imgW = img.naturalWidth || 1;
      imgH = img.naturalHeight || 1;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      texLoaded = true;
      setGlReady(true);
      render();
    };

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cover: [number, number] = [1, 1];
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      // object-cover
      const s = Math.max(w / imgW, h / imgH);
      cover = [w / (imgW * s), h / (imgH * s)];
    };

    let mouse: [number, number] = [0.5, 0.5];
    let active = 0;
    let target = 0;
    let visible = false;
    let raf = 0;
    let runningLoop = false;
    const t0 = performance.now();

    function draw() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      gl.uniform2f(uCover, cover[0], cover[1]);
      gl.uniform2f(uMouse, mouse[0], mouse[1]);
      gl.uniform1f(uAspect, w / Math.max(1, h));
      gl.uniform1f(uTime, (performance.now() - t0) / 1000);
      gl.uniform1f(uActive, active);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function render() {
      if (texLoaded) draw();
    }

    function loop() {
      active += (target - active) * 0.08;
      render();
      if (visible && (active > 0.002 || target > 0)) {
        raf = requestAnimationFrame(loop);
      } else {
        runningLoop = false;
        active = 0;
        render(); // congela imagen sin distorsión
      }
    }
    const startLoop = () => {
      if (runningLoop || !visible) return;
      runningLoop = true;
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: MouseEvent) => {
      const r = wrap.getBoundingClientRect();
      const inside =
        e.clientX >= r.left - 120 &&
        e.clientX <= r.right + 120 &&
        e.clientY >= r.top - 120 &&
        e.clientY <= r.bottom + 120;
      if (inside) {
        mouse = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
        target = 1;
        startLoop();
      } else {
        target = 0;
      }
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      render();
    });
    ro.observe(wrap);
    window.addEventListener("mousemove", onMove, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        if (visible) startLoop();
      },
      { threshold: 0 }
    );
    io.observe(wrap);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      ro.disconnect();
      io.disconnect();
      const lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    };
  }, [src]);

  return (
    <div ref={wrapRef} className={`absolute inset-0 ${className}`}>
      {/* Fallback / base (móvil, sin WebGL, mientras carga) */}
      <div
        aria-hidden="true"
        style={{ backgroundImage: `url(${src})` }}
        className={`absolute inset-0 h-full w-full bg-cover bg-center transition-opacity duration-500 ${glReady ? "opacity-0" : "opacity-100"}`}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${glReady ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
