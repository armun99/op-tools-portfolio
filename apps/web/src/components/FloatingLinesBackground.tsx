import { useEffect, useRef } from "react";

/** Emerald start color from React Bits Floating Lines (gradientStart=10B981) */
const GRADIENT_START = "#10B981";

type Line = {
  y: number;
  amp: number;
  freq: number;
  speed: number;
  phase: number;
  width: number;
  alpha: number;
};

/**
 * Full-viewport animated floating lines (behind navbar + content).
 * @see https://reactbits.dev/backgrounds/floating-lines?gradientStart=10B981
 */
export function FloatingLinesBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let lines: Line[] = [];
    let time = 0;

    const baseColor = () => {
      const styles = getComputedStyle(document.documentElement);
      return (
        styles.getPropertyValue("--background").trim() ||
        (document.documentElement.classList.contains("dark") ? "#050505" : "#F7FBFA")
      );
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { innerWidth: w, innerHeight: h } = window;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.max(10, Math.floor(h / 55));
      lines = Array.from({ length: count }, (_, i) => ({
        y: (h / (count + 1)) * (i + 1),
        amp: 20 + (i % 5) * 7,
        freq: 0.0025 + (i % 4) * 0.0006,
        speed: 0.004 + (i % 6) * 0.0012,
        phase: i * 0.7,
        width: 1.1 + (i % 3) * 0.45,
        alpha: 0.18 + (i % 5) * 0.05,
      }));
    };

    const draw = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      time += 1;

      // Solid page base so lines cover the full viewport (including under navbar)
      ctx.fillStyle = baseColor();
      ctx.fillRect(0, 0, w, h);

      const wash = ctx.createLinearGradient(0, 0, w, h);
      wash.addColorStop(0, "rgba(16, 185, 129, 0.1)");
      wash.addColorStop(0.45, "rgba(16, 185, 129, 0.04)");
      wash.addColorStop(1, "rgba(16, 185, 129, 0.12)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, w, h);

      for (const line of lines) {
        const gradient = ctx.createLinearGradient(0, 0, w, 0);
        gradient.addColorStop(0, "rgba(16, 185, 129, 0)");
        gradient.addColorStop(0.2, `rgba(16, 185, 129, ${line.alpha})`);
        gradient.addColorStop(0.5, `rgba(52, 211, 153, ${line.alpha * 1.25})`);
        gradient.addColorStop(0.8, `rgba(16, 185, 129, ${line.alpha})`);
        gradient.addColorStop(1, "rgba(16, 185, 129, 0)");

        ctx.beginPath();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = line.width;
        ctx.lineCap = "round";

        const step = 8;
        for (let x = 0; x <= w; x += step) {
          const y =
            line.y +
            Math.sin(x * line.freq + time * line.speed + line.phase) * line.amp +
            Math.sin(x * line.freq * 0.45 - time * line.speed * 0.7 + line.phase) *
              (line.amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      raf = requestAnimationFrame(draw);
    };

    resize();
    draw();
    window.addEventListener("resize", resize);

    const themeObserver = new MutationObserver(() => {
      // baseColor() is read each frame; force a resize if needed
      resize();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      themeObserver.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      data-gradient-start={GRADIENT_START}
    />
  );
}
