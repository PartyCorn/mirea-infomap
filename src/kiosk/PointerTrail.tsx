import { useEffect, useRef } from 'react';

type Pt = { x: number; y: number; t: number };

const LIFE = 180;
const HEAD_LIFE = 700;
const PRESS_LIFE = 400;
const COLOR = '105,112,124';

/** Тонкий след курсора/пальца поверх карты: в киоске системный курсор скрыт,
 * след помогает видеть, куда указывает мышь, и куда прикладывают палец. */
export function PointerTrail() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(window.innerWidth * dpr));
      cv.height = Math.max(1, Math.round(window.innerHeight * dpr));
    };
    resize();
    const pts: Pt[] = [];
    const presses: Pt[] = [];
    const head: Pt = { x: -100, y: -100, t: -1e6 };
    // во время pinch-zoom активны два пальца: следуем только за одним, чтобы не рисовать зигзаг
    let activeId: number | null = null;
    let raf = 0;
    const draw = (now: number) => {
      raf = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr);
      while (pts.length && now - pts[0].t > LIFE) pts.shift();
      ctx.lineCap = 'round';
      ctx.lineWidth = 1;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const al = 1 - (now - b.t) / LIFE;
        if (al <= 0) continue;
        ctx.strokeStyle = `rgba(${COLOR},${(al * 0.3).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let i = presses.length - 1; i >= 0; i--) {
        const p = presses[i], u = (now - p.t) / PRESS_LIFE;
        if (u >= 1) { presses.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(${COLOR},${(0.16 * (1 - u)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + 10 * u, 0, Math.PI * 2);
        ctx.stroke();
      }
      const hu = (now - head.t) / HEAD_LIFE;
      if (hu < 1) {
        const al = hu < 0.35 ? 0.45 : 0.45 * (1 - (hu - 0.35) / 0.65);
        ctx.fillStyle = `rgba(${COLOR},${al.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (pts.length || presses.length || hu < 1) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => {
      if (activeId !== null && e.pointerId !== activeId) return;
      const t = performance.now();
      pts.push({ x: e.clientX, y: e.clientY, t });
      if (pts.length > 40) pts.shift();
      head.x = e.clientX; head.y = e.clientY; head.t = t;
      kick();
    };
    const down = (e: PointerEvent) => {
      if (activeId === null) activeId = e.pointerId;
      if (e.pointerId !== activeId) return;
      presses.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (presses.length > 6) presses.shift();
      kick();
    };
    const up = (e: PointerEvent) => { if (e.pointerId === activeId) activeId = null; };
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas className="ptrail" ref={ref} />;
}
