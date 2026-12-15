/**
 * 시험이 다 끝난 과목: D-day 자리에 ♥ (사용자 2026-12-15).
 * 마우스를 올리면 "수고하셨습니다", 누르면 전체 화면에 폭죽 · 꽃가루 · 떠오르는 하트와 함께 고생했다는 말.
 * 길게(약 15초) 터지다가 마지막에 한꺼번에 크게 터진다. 아무 데나 누르거나 Esc면 닫힌다.
 * 색은 tokens.css 변수를 읽어 쓴다 — 테마가 바뀌어도 그 테마 색으로 터진다.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Heart } from 'lucide-react';
import './Cheer.css';

/** D-day 자리의 ♥. tipBelow: 이름표를 아래에 (홈 카드). 왼쪽 줄 안에서는 줄의 data-tip이 옆에 띄운다 */
export function ExamHeart({ subject, exam, className = '', tipBelow }: { subject?: string; exam?: string; className?: string; tipBelow?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`exam-heart${tipBelow ? ' tip-below' : ''} ${className}`} data-tip="수고하셨습니다"
        aria-label={`수고하셨습니다${subject ? ` — ${subject}` : ''} 시험이 모두 끝났어요`} onClick={() => setOpen(true)}>
        <Heart size={16} fill="currentColor" strokeWidth={0} aria-hidden />
      </button>
      {open && <Cheer subject={subject} exam={exam} onClose={() => setOpen(false)} />}
    </>
  );
}

const SHOW_MS = 16_000; // 이만큼 지나면 스르르 닫힌다
const FINALE_MS = 9_500; // 마지막 한꺼번에 터지기
const ROCKETS_UNTIL = 11_500;
const LEAVE_MS = 900;
const CLOSE_GUARD_MS = 900; // 여는 클릭이 두 번 눌려 바로 닫히지 않게

export function Cheer({ subject, exam, onClose }: { subject?: string; exam?: string; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallRef = useRef<HTMLCanvasElement>(null);
  const [leaving, setLeaving] = useState(false);
  const openedAt = useRef(0);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const close = () => {
    if (performance.now() - openedAt.current < CLOSE_GUARD_MS) return;
    setLeaving(true);
  };

  useEffect(() => {
    openedAt.current = performance.now();
    const auto = window.setTimeout(() => setLeaving(true), SHOW_MS);
    return () => window.clearTimeout(auto);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(onClose, LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [leaving, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setLeaving(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current, fall = fallRef.current;
    if (!canvas || !fall || reduced) return;
    return runFireworks(canvas, fall);
  }, [reduced]);

  const title = '수고하셨습니다';
  const line = subject ? `${subject}${exam ? ` ${exam}` : ''}까지 전부 끝났어요` : '시험이 전부 끝났어요';

  return createPortal(
    <button type="button" className={`cheer${leaving ? ' leaving' : ''}${reduced ? ' still' : ''}`} onClick={close} autoFocus
      aria-label={`${title}. ${line}. 한 학기 동안 정말 고생 많았어요. 누르면 닫혀요`}>
      <span className="cheer-glow" aria-hidden />
      <canvas ref={canvasRef} className="cheer-canvas" aria-hidden />
      <canvas ref={fallRef} className="cheer-canvas" aria-hidden />
      <span className="cheer-msg" aria-hidden>
        <span className="cheer-heart"><Heart size={84} fill="currentColor" strokeWidth={0} /></span>
        <span className="cheer-title">
          {[...title].map((ch, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{ch}</span>)}
        </span>
        <span className="cheer-line">{line}</span>
        <span className="cheer-line cheer-line2">한 학기 동안 정말 고생 많았어요</span>
        <span className="cheer-line cheer-line3">이제 푹 쉬어요 🎉</span>
      </span>
      <span className="cheer-hint" aria-hidden>아무 데나 누르면 닫혀요</span>
    </button>,
    document.body,
  );
}

// ── 폭죽 그리기 (canvas 둘: 꼬리가 남는 폭죽 · 매번 새로 그리는 꽃가루와 하트).
//    60fps 기준 속도를 dt로 맞춘다 — 느린 폰에서도 같은 시간에 끝난다

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; twinkle: boolean; drag: number; grav: number };
type Rocket = { x: number; y: number; vx: number; vy: number; color: string; color2: string; shape: Shape; power: number };
type Paper = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number; color: string; wob: number; ws: number };
type Floaty = { x: number; y: number; vy: number; size: number; sway: number; phase: number; color: string; life: number; max: number };
type Shape = 'ball' | 'ring' | 'heart' | 'willow' | 'double';

/** tokens.css의 색을 canvas가 알아듣는 rgb(...)로 — 테마가 color-mix로 정의해도 브라우저가 풀어 준다 */
function themeColors(): string[] {
  const probe = document.createElement('i');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const out: string[] = [];
  for (const v of ['--color-danger', '--color-warn', '--color-star', '--color-ok', '--color-select', '--color-accent']) {
    probe.style.color = '';
    probe.style.color = `var(${v})`;
    const c = getComputedStyle(probe).color;
    if (c && !out.includes(c)) out.push(c);
  }
  probe.remove();
  return out.length ? out : ['rgb(255 255 255)'];
}

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.closePath();
}

function runFireworks(canvas: HTMLCanvasElement, fall: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  const fx = fall.getContext('2d');
  if (!ctx || !fx) return () => {};
  const colors = themeColors();
  const pick = () => colors[Math.floor(Math.random() * colors.length)]!;
  const heartColor = colors[0]!; // danger = 빨강 계열
  let w = 0, h = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    for (const c of [canvas, fall]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const small = Math.min(w, h) < 600; // 폰은 조금 적게
  const scale = small ? 0.65 : 1;
  const sparks: Spark[] = [];
  const rockets: Rocket[] = [];
  const papers: Paper[] = [];
  const floaties: Floaty[] = [];
  const SHAPES: Shape[] = ['ball', 'ball', 'ring', 'heart', 'willow', 'double'];

  const launch = (x = w * (0.12 + Math.random() * 0.76), shape: Shape = SHAPES[Math.floor(Math.random() * SHAPES.length)]!, power = 1) => {
    const targetY = h * (0.12 + Math.random() * 0.35);
    const vy = -Math.sqrt(2 * 0.12 * (h - targetY)); // 꼭대기에서 터지게
    rockets.push({ x, y: h + 6, vx: (Math.random() - 0.5) * 1.2, vy, color: pick(), color2: pick(), shape, power });
  };

  const burst = (r: Rocket) => {
    const n = Math.round((r.shape === 'willow' ? 110 : r.shape === 'heart' ? 90 : 80) * scale * r.power);
    const speed = (small ? 4.2 : 5.6) * r.power;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let vx: number, vy: number;
      if (r.shape === 'heart') {
        // 하트 곡선: x = 16 sin³t, y = 13cos t − 5cos 2t − 2cos 3t − cos 4t
        const hx = 16 * Math.sin(a) ** 3, hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
        vx = (hx / 16) * speed; vy = (hy / 16) * speed;
      } else if (r.shape === 'ring') {
        vx = Math.cos(a) * speed; vy = Math.sin(a) * speed;
      } else {
        const s = speed * (0.25 + Math.random() * 0.85);
        const b = Math.random() * Math.PI * 2;
        vx = Math.cos(b) * s; vy = Math.sin(b) * s;
      }
      const willow = r.shape === 'willow';
      const color = r.shape === 'heart' ? heartColor : r.shape === 'double' && i % 2 ? r.color2 : r.color;
      const max = willow ? 150 + Math.random() * 60 : 70 + Math.random() * 40;
      sparks.push({ x: r.x, y: r.y, vx, vy, life: max, max, color, size: willow ? 1.6 : 2.2, twinkle: Math.random() < 0.35, drag: willow ? 0.965 : 0.975, grav: willow ? 0.035 : 0.055 });
    }
    if (r.shape === 'double') {
      for (let i = 0; i < n / 2; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * 0.45 * Math.random();
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 60, max: 60, color: r.color2, size: 2, twinkle: true, drag: 0.97, grav: 0.04 });
      }
    }
    // 터질 때마다 꽃가루 조금
    for (let i = 0; i < 14 * scale; i++) addPaper(r.x + (Math.random() - 0.5) * 60, r.y);
  };

  const addPaper = (x: number, y: number, fromTop = false) => {
    papers.push({
      x, y, vx: fromTop ? (Math.random() - 0.5) * 1.2 : (Math.random() - 0.5) * 6, vy: fromTop ? 1 + Math.random() * 1.5 : -2 - Math.random() * 3,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, color: pick(), wob: Math.random() * 6, ws: 0.05 + Math.random() * 0.08,
    });
  };

  const addFloaty = () => {
    const max = 360 + Math.random() * 200;
    floaties.push({ x: w * Math.random(), y: h + 30, vy: 0.8 + Math.random() * 1.1, size: 14 + Math.random() * 22, sway: 10 + Math.random() * 30, phase: Math.random() * 6, color: Math.random() < 0.7 ? heartColor : pick(), life: max, max });
  };

  const start = performance.now();
  let last = start;
  let nextRocket = 250;
  let nextPaper = 0;
  let nextFloaty = 600;
  let finaleDone = false;
  let raf = 0;
  const timers: number[] = [];

  const frame = (now: number) => {
    const t = now - start;
    const k = Math.min(3, (now - last) / 16.67);
    last = now;

    // 폭죽: 처음엔 드문드문, 점점 잦아지다가 마지막에 한꺼번에
    if (t < ROCKETS_UNTIL && t >= nextRocket) {
      const many = t > 5_000 ? 2 : 1;
      for (let i = 0; i < many; i++) launch();
      nextRocket = t + Math.max(260, 1_100 - t / 9);
    }
    if (!finaleDone && t >= FINALE_MS) {
      finaleDone = true;
      const n = small ? 7 : 12;
      for (let i = 0; i < n; i++) timers.push(window.setTimeout(() => launch(w * (0.08 + (0.84 * i) / (n - 1)), i === Math.floor(n / 2) ? 'heart' : SHAPES[i % SHAPES.length], 1.25), i * 70));
    }
    // 꽃가루는 위에서 계속 내린다 (닫힐 때까지)
    if (t >= nextPaper) {
      for (let i = 0; i < (small ? 2 : 4); i++) addPaper(Math.random() * w, -10, true);
      nextPaper = t + 90;
    }
    // 하트가 아래에서 천천히 떠오른다
    if (t >= nextFloaty) {
      addFloaty();
      nextFloaty = t + (small ? 520 : 360);
    }

    // 꼬리가 남게: 지우개를 조금씩만
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]!;
      r.x += r.vx * k; r.y += r.vy * k; r.vy += 0.12 * k;
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2); ctx.fill();
      if (Math.random() < 0.6) sparks.push({ x: r.x, y: r.y + 4, vx: (Math.random() - 0.5) * 0.6, vy: 1 + Math.random(), life: 22, max: 22, color: r.color, size: 1.4, twinkle: false, drag: 0.95, grav: 0.02 });
      if (r.vy >= -0.6) { burst(r); rockets.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]!;
      const f = p.drag ** k;
      p.vx *= f; p.vy = p.vy * f + p.grav * k;
      p.x += p.vx * k; p.y += p.vy * k;
      p.life -= k;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      const a = p.life / p.max;
      if (p.twinkle && Math.random() < 0.3) continue;
      ctx.globalAlpha = Math.min(1, a * 1.4);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.7), 0, Math.PI * 2); ctx.fill();
    }

    ctx.globalAlpha = 1;
    fx.clearRect(0, 0, w, h);
    for (let i = floaties.length - 1; i >= 0; i--) {
      const fl = floaties[i]!;
      fl.y -= fl.vy * k; fl.life -= k;
      if (fl.life <= 0 || fl.y < -40) { floaties.splice(i, 1); continue; }
      const x = fl.x + Math.sin(fl.phase + fl.y / 60) * fl.sway;
      const a = Math.min(1, fl.life / 60, (fl.max - fl.life) / 40);
      fx.globalAlpha = a * 0.75;
      fx.fillStyle = fl.color;
      heartPath(fx, x, fl.y, fl.size);
      fx.fill();
    }
    for (let i = papers.length - 1; i >= 0; i--) {
      const q = papers[i]!;
      q.vx *= 0.985 ** k; q.vy = Math.min(2.6, q.vy + 0.05 * k);
      q.wob += q.ws * k; q.rot += q.vr * k;
      q.x += (q.vx + Math.sin(q.wob) * 0.8) * k; q.y += q.vy * k;
      if (q.y > h + 20) { papers.splice(i, 1); continue; }
      fx.globalAlpha = 0.95;
      fx.save();
      fx.translate(q.x, q.y); fx.rotate(q.rot);
      fx.scale(1, Math.cos(q.wob * 2)); // 뒤집히며 반짝
      fx.fillStyle = q.color;
      fx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
      fx.restore();
    }
    fx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    timers.forEach((x) => window.clearTimeout(x));
    window.removeEventListener('resize', resize);
  };
}
