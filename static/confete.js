// Comemoração da tela "Sessão concluída": confete (dois canhões nos cantos de baixo) e fogos pequenos.
// Sem dependências e sem nada de fora (a CSP só aceita o próprio site). Sem som e sem vibração.
// A parte de cima é pura (testada no Node); só launchCelebration() mexe no DOM.

// ---------- parâmetros (dá para ajustar aqui) ----------
/** Cores da identidade visual (sem branco puro: some no tema claro). */
export const COLORS = Object.freeze(['#F8C8DC', '#F2A7C6', '#D6578C', '#CDB8F0', '#FFD8B8', '#FFE08A']);
export const PARAMS = Object.freeze({
  perCannonSmall: 70,   // peças por canhão em telas de até 480px (iPhone)
  perCannonLarge: 120,  // a partir de 768px (iPad, computador); no meio, proporcional à largura
  bursts: 3,            // explosões de fogos
  sparksPerBurst: 26,   // partículas por explosão
  burstWindow: 1.5,     // as explosões começam nos primeiros N segundos
  gravity: 1.1,         // em alturas de tela por s² (a física acompanha o tamanho da tela)
  drag: 1.6,            // atrito do ar do confete, por segundo
  sparkDrag: 2.6,       // atrito das faíscas (freiam mais rápido)
  fadeFrom: 0.7,        // o confete começa a sumir aos 70% da vida
  maxSeconds: 3.2,      // nenhuma partícula vive além disto (a animação inteira cabe em ~3 s)
  maxDpr: 2,            // devicePixelRatio máximo do canvas
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Peças de confete por canhão, proporcional à largura da janela. */
export function confettiPerCannon(width, p = PARAMS) {
  const t = clamp((Number(width) - 480) / (768 - 480), 0, 1) || 0;
  return Math.round(lerp(p.perCannonSmall, p.perCannonLarge, t));
}

/**
 * Cria todas as partículas da comemoração para uma tela de width × height (px CSS).
 * rng devolve [0, 1) (Math.random por padrão). Cada partícula:
 * { kind: 'confetti'|'spark', shape: 'rect'|'circle'|'heart'|'line', color, x, y, vx, vy, rot, vr, flip, vflip,
 *   size, delay, life, age, drag }. Unidades: px e segundos.
 */
export function createParticles({ width, height, rng = Math.random, params = PARAMS }) {
  const w = Math.max(1, Number(width) || 1), h = Math.max(1, Number(height) || 1);
  const r = () => { const v = Number(rng()); return Number.isFinite(v) ? clamp(v, 0, 0.999999) : 0.5; };
  const pick = (a) => a[Math.floor(r() * a.length)];
  const out = [];
  const n = confettiPerCannon(w, params);
  const scale = clamp(Math.min(w, h) / 400, 0.8, 1.4); // peças um pouco maiores no iPad
  for (const side of [0, 1]) {
    for (let i = 0; i < n; i++) {
      // para cima e para dentro: 55° a 80° acima da horizontal, apontando para o centro
      const ang = (55 + r() * 25) * Math.PI / 180;
      const speed = h * (1.25 + r() * 0.75);
      const dir = side === 0 ? 1 : -1;
      const s = r();
      out.push({
        kind: 'confetti', shape: s < 0.62 ? 'rect' : s < 0.9 ? 'circle' : 'heart', color: pick(COLORS),
        x: side === 0 ? -4 : w + 4, y: h + 4,
        vx: Math.cos(ang) * speed * dir * (0.55 + r() * 0.35), vy: -Math.sin(ang) * speed,
        rot: r() * Math.PI * 2, vr: (r() - 0.5) * 14, flip: r() * Math.PI * 2, vflip: 6 + r() * 8,
        size: (6 + r() * 6) * scale, delay: r() * 0.25, life: 2.2 + r() * 0.7, age: 0, drag: params.drag,
      });
    }
  }
  for (let b = 0; b < params.bursts; b++) {
    const cx = w * (0.15 + r() * 0.7), cy = h * (0.08 + r() * 0.37); // metade de cima
    const delay = 0.15 + (b + r() * 0.8) * (params.burstWindow - 0.15) / params.bursts;
    const color = pick(COLORS), color2 = pick(COLORS);
    const sp = Math.min(w, h) * (0.55 + r() * 0.25);
    for (let i = 0; i < params.sparksPerBurst; i++) {
      const a = (i / params.sparksPerBurst) * Math.PI * 2 + r() * 0.2;
      const v = sp * (0.75 + r() * 0.35);
      out.push({
        kind: 'spark', shape: 'line', color: i % 3 ? color : color2, x: cx, y: cy,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: 0, vr: 0, flip: 0, vflip: 0,
        size: 2 * scale, delay, life: 0.8 + r() * 0.35, age: 0, drag: params.sparkDrag,
      });
    }
  }
  for (const p of out) p.life = Math.min(p.life, params.maxSeconds - p.delay);
  return out;
}

/** Avança a física dt segundos (gravidade, atrito do ar, rotação, vida). Muda as partículas no lugar. */
export function step(particles, dt, height, params = PARAMS) {
  dt = clamp(Number(dt) || 0, 0, 0.1); // aba que volta depois de muito tempo não "pula"
  const g = params.gravity * Math.max(1, Number(height) || 1); // px/s²
  for (const p of particles) {
    const before = p.age - p.delay;
    p.age += dt;
    const t = Math.min(dt, p.age - p.delay, p.life - Math.max(0, before)); // só a parte do dt depois do atraso
    if (t <= 0 || before >= p.life) continue;
    const k = Math.exp(-p.drag * t);
    p.vx *= k; p.vy = p.vy * k + (p.kind === 'spark' ? g * 0.35 : g) * t;
    if (p.kind === 'confetti') p.vx += Math.sin(p.flip) * 30 * t; // balança um pouco ao cair
    p.x += p.vx * t; p.y += p.vy * t;
    p.rot += p.vr * t; p.flip += p.vflip * t;
  }
  return particles;
}

/** Opacidade de 0 a 1 (0 antes de começar e depois de morrer). */
export function alpha(p, params = PARAMS) {
  const f = (p.age - p.delay) / p.life;
  if (f <= 0 || f >= 1) return 0;
  if (p.kind === 'spark') return 1 - f * f;
  return f < params.fadeFrom ? 1 : 1 - (f - params.fadeFrom) / (1 - params.fadeFrom);
}

export const isDead = (p) => p.age - p.delay >= p.life;
/** A animação terminou? (todas as partículas mortas) */
export const isFinished = (particles) => particles.every(isDead);

// ---------- desenho e DOM ----------
function heartPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.9, -s * 0.25, -s * 0.45, -s * 0.95, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.45, -s * 0.95, s * 0.9, -s * 0.25, 0, s * 0.35);
  ctx.closePath();
}

export function draw(ctx, particles) {
  for (const p of particles) {
    const a = alpha(p);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    if (p.kind === 'spark') {
      // rastro curto: linha da posição de um instante atrás até a atual
      ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.lineTo(p.x, p.y); ctx.stroke();
      continue;
    }
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    const fy = Math.abs(Math.cos(p.flip)) * 0.8 + 0.2; // "vira" no ar
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size * 0.3 * fy, p.size, p.size * 0.6 * fy);
    else if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.size * 0.32, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.scale(1, fy); heartPath(ctx, p.size * 0.75); ctx.fill(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

const reducedMotion = (win) => !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Mostra a comemoração por cima da tela (sem bloquear toques) e some sozinha em ~3 s.
 * Devolve cancel(). Com "reduzir movimento" ligado, não faz nada.
 * opts.onFrame(ms) recebe o tempo de cada quadro (física + desenho), para medir.
 */
export function launchCelebration(opts = {}) {
  const win = opts.window || globalThis.window;
  const noop = () => {};
  if (!win || !win.document || reducedMotion(win)) return noop;
  const doc = win.document;
  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'celebration';
  // acima do conteúdo e do cabeçalho (5), abaixo de modais (50), avisos (80) e "Nova versão" (90)
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return noop;
  let W = 0, H = 0;
  const size = () => {
    W = win.innerWidth || doc.documentElement.clientWidth || 1;
    H = win.innerHeight || doc.documentElement.clientHeight || 1;
    const dpr = Math.min(PARAMS.maxDpr, win.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  const particles = createParticles({ width: W, height: H, rng: opts.rng });
  const H0 = H; // a física usa a altura do começo (girar o aparelho no meio não muda a trajetória)
  doc.body.appendChild(canvas);

  let raf = 0, last = 0, done = false, elapsed = 0;
  const frame = (t) => {
    raf = 0;
    if (done) return;
    const t0 = win.performance ? win.performance.now() : Date.now();
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    elapsed += Math.min(dt, 0.1);
    step(particles, dt, H0);
    ctx.clearRect(0, 0, W, H);
    draw(ctx, particles);
    if (opts.onFrame) opts.onFrame((win.performance ? win.performance.now() : Date.now()) - t0);
    if (isFinished(particles) || elapsed > PARAMS.maxSeconds + 0.5) { cancel(); return; }
    raf = win.requestAnimationFrame(frame);
  };
  const onVis = () => {
    if (done) return;
    if (doc.hidden) { if (raf) win.cancelAnimationFrame(raf); raf = 0; }   // pausa
    else if (!raf) { last = 0; raf = win.requestAnimationFrame(frame); }  // retoma de onde parou
  };
  const onResize = () => { if (!done) size(); };
  function cancel() {
    if (done) return;
    done = true;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    doc.removeEventListener('visibilitychange', onVis);
    win.removeEventListener('resize', onResize);
    win.removeEventListener('pagehide', cancel);
    canvas.remove();
  }
  doc.addEventListener('visibilitychange', onVis);
  win.addEventListener('resize', onResize);
  win.addEventListener('pagehide', cancel);
  if (!doc.hidden) raf = win.requestAnimationFrame(frame);
  return cancel;
}
