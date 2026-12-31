import {
  QrCode,
  ShieldCheck,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
  as?: 'div' | 'section' | 'article';
  style?: CSSProperties;
}

/**
 * Interactive GPU-accelerated 3D glass tilt surface with pointer-tracking
 * specular glare. Only tilts on mouse pointers and respects reduced motion.
 */
export function TiltCard3D({
  children,
  className,
  maxTilt = 6,
  glare = true,
  as = 'div',
  style,
}: TiltCard3DProps) {
  const ref = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      const px = (clientX - rect.left) / rect.width;
      const py = (clientY - rect.top) / rect.height;
      const clampedX = Math.max(0, Math.min(1, px));
      const clampedY = Math.max(0, Math.min(1, py));
      const rx = (0.5 - clampedY) * (maxTilt * 2);
      const ry = (clampedX - 0.5) * (maxTilt * 2);
      node.dataset.tilting = 'true';
      node.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      node.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      node.style.setProperty('--ty', '-2px');
      node.style.setProperty('--gx', `${(clampedX * 100).toFixed(1)}%`);
      node.style.setProperty('--gy', `${(clampedY * 100).toFixed(1)}%`);
    });
  };

  const handlePointerLeave = () => {
    const node = ref.current;
    if (!node) return;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    delete node.dataset.tilting;
    node.style.setProperty('--rx', '0deg');
    node.style.setProperty('--ry', '0deg');
    node.style.setProperty('--ty', '0px');
  };

  const content = (
    <>
      {glare ? <span aria-hidden="true" className="fo-tilt-glare" /> : null}
      {children}
    </>
  );

  const sharedClass = cn('fo-tilt-3d overflow-hidden', className);

  if (as === 'section') {
    return (
      <section
        ref={(el) => {
          ref.current = el;
        }}
        className={sharedClass}
        style={style}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {content}
      </section>
    );
  }

  if (as === 'article') {
    return (
      <article
        ref={(el) => {
          ref.current = el;
        }}
        className={sharedClass}
        style={style}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {content}
      </article>
    );
  }

  return (
    <div
      ref={(el) => {
        ref.current = el;
      }}
      className={sharedClass}
      style={style}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {content}
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  locale?: boolean;
  className?: string;
}

/**
 * Smooth ease-out-cubic numeric counter for KPI figures with tabular-nums.
 */
export function AnimatedNumber({
  value,
  durationMs = 700,
  decimals = 0,
  prefix = '',
  suffix = '',
  locale = true,
  className,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState<number>(() =>
    prefersReducedMotion() ? value : 0,
  );
  const fromRef = useRef<number>(prefersReducedMotion() ? value : 0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    const startVal = fromRef.current;
    const delta = value - startVal;
    if (Math.abs(delta) < 0.0001) {
      setDisplay(value);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + delta * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
        setDisplay(value);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const rounded =
    decimals > 0
      ? Number(display.toFixed(decimals))
      : Math.round(display);
  const formatted = locale
    ? new Intl.NumberFormat('vi-VN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(rounded)
    : rounded.toFixed(decimals);

  return (
    <span className={cn('tabular-nums', className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Pure CSS 3D layered frosted-glass prism visualizing the 4 stages of the
 * farm-to-school food traceability chain with gentle mouse parallax.
 */
export function HeroSupply3DScene() {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const [rot, setRot] = useState<{ x: number; y: number }>({ x: 14, y: -14 });

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const el = sceneRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    setRot({
      x: Number((14 - py * 12).toFixed(2)),
      y: Number((-14 + px * 18).toFixed(2)),
    });
  };

  const resetRot = () => setRot({ x: 14, y: -14 });

  const layers = [
    { z: 0, label: 'Nguồn gốc', icon: ShieldCheck, tint: 'from-white/85 to-emerald-50/75' },
    { z: 18, label: 'Chuỗi lạnh', icon: ThermometerSnowflake, tint: 'from-white/80 to-cyan-50/70' },
    { z: 36, label: 'Vận chuyển', icon: Truck, tint: 'from-white/82 to-emerald-50/80' },
    { z: 54, label: 'Xác thực QR', icon: QrCode, tint: 'from-white/92 to-emerald-100/80' },
  ] as const;

  return (
    <div
      ref={sceneRef}
      onPointerMove={handleMove}
      onPointerLeave={resetRot}
      className="relative flex h-[185px] w-full items-center justify-center overflow-hidden rounded-[22px] border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 via-white/55 to-teal-50/65 p-4"
      aria-hidden="true"
    >
      {/* Orbit rings */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="animate-fo-orbit-slow h-44 w-44 rounded-full border border-dashed border-emerald-500/25" />
      </div>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="animate-fo-orbit-reverse h-32 w-32 rounded-full border border-teal-500/20" />
      </div>

      {/* Stacked 3D Isometric Glass Layers */}
      <div
        className="relative h-28 w-44 transition-transform duration-300 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `perspective(900px) rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
        }}
      >
        {layers.map((layer, idx) => {
          const Icon = layer.icon;
          const offsetX = idx * 6 - 9;
          const offsetY = (3 - idx) * 9 - 14;
          return (
            <div
              key={layer.label}
              className={cn(
                'animate-fo-float-3d absolute inset-x-0 top-6 mx-auto flex h-12 w-36 items-center justify-between rounded-[14px] border border-white/85 bg-gradient-to-r px-3 shadow-[0_12px_28px_-14px_rgba(21,128,61,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md',
                layer.tint,
              )}
              style={{
                transform: `translate3d(${offsetX}px, ${offsetY}px, ${layer.z}px)`,
                animationDelay: `${idx * -0.9}s`,
              }}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                <Icon className="h-3.5 w-3.5 text-[#15803D]" />
                {layer.label}
              </span>
              <span className="h-2 w-2 rounded-full bg-[#16A34A] shadow-[0_0_8px_rgba(22,163,74,0.8)]" />
            </div>
          );
        })}
      </div>

      {/* Live Cold-Chain Status Pill */}
      <div className="absolute bottom-2.5 right-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/85 px-2.5 py-1 text-[10.5px] font-semibold text-[#14532D] shadow-sm backdrop-blur-md">
        <span className="relative flex h-2 w-2">
          <span className="animate-fo-ping-soft absolute inline-flex h-full w-full rounded-full bg-[#16A34A]" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#15803D]" />
        </span>
        <span className="tabular-nums">Chuỗi lạnh 2–4°C • QR Xác thực</span>
      </div>
    </div>
  );
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

/**
 * Lightweight HTML5 Canvas 3D perspective particle & node network
 * rendered inside the ambient emerald backdrop. Automatically pauses when
 * hidden or when prefers-reduced-motion is active.
 */
export function Ambient3DConstellation() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const FOCAL = 420;
    const DEPTH = 560;
    const COUNT = 28;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let pointerX = 0;
    let pointerY = 0;
    let rafId = 0;
    let running = !document.hidden;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const particles: Particle3D[] = Array.from({ length: COUNT }, (_, i) => ({
      x: ((i * 197) % 1000) / 1000 * width - width / 2,
      y: ((i * 353) % 1000) / 1000 * height - height / 2,
      z: ((i * 131) % 1000) / 1000 * DEPTH + 60,
      vx: (((i * 29) % 100) / 100 - 0.5) * 0.24,
      vy: (((i * 47) % 100) / 100 - 0.5) * 0.2,
      vz: (((i * 17) % 100) / 100 - 0.5) * 0.28,
      size: 1.6 + (i % 3) * 0.85,
    }));

    const onPointerMove = (e: globalThis.MouseEvent) => {
      pointerX = (e.clientX / Math.max(1, width) - 0.5) * 32;
      pointerY = (e.clientY / Math.max(1, height) - 0.5) * 24;
    };

    const onVisibility = () => {
      running = !document.hidden;
      if (running && rafId === 0) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const draw = () => {
      rafId = 0;
      if (!running) return;
      ctx.clearRect(0, 0, width, height);

      const projected: Array<{ sx: number; sy: number; scale: number; alpha: number }> = [];

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;

        if (p.x < -width * 0.65 || p.x > width * 0.65) p.vx *= -1;
        if (p.y < -height * 0.65 || p.y > height * 0.65) p.vy *= -1;
        if (p.z < 70 || p.z > DEPTH) p.vz *= -1;

        const scale = FOCAL / (FOCAL + p.z);
        const sx = width / 2 + (p.x - pointerX * (1 - scale)) * scale;
        const sy = height / 2 + (p.y - pointerY * (1 - scale)) * scale;
        const alpha = Math.max(0.14, Math.min(0.68, scale * 0.82));
        projected.push({ sx, sy, scale, alpha });

        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1, p.size * scale * 1.45), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(236, 253, 245, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Gossamer lines connecting nearby 3D points
      ctx.lineWidth = 0.85;
      for (let i = 0; i < projected.length; i += 1) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j += 1) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const dist = Math.hypot(dx, dy);
          if (dist < 145) {
            const lineAlpha = (1 - dist / 145) * 0.24 * Math.min(a.alpha, b.alpha) * 1.6;
            ctx.strokeStyle = `rgba(209, 250, 229, ${Math.min(0.32, lineAlpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(draw);

    return () => {
      running = false;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
    />
  );
}
