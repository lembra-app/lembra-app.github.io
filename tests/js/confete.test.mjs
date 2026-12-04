// Comemoração (static/confete.js): a parte pura, sem DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, PARAMS, confettiPerCannon, createParticles, step, alpha, isFinished, isDead, launchCelebration } from '../../static/confete.js';

/** rng determinístico (mulberry32). */
function seeded(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const finite = (p) => ['x', 'y', 'vx', 'vy', 'rot', 'vr', 'flip', 'vflip', 'size', 'delay', 'life', 'age'].every((k) => Number.isFinite(p[k]));

/** Roda a física em quadros de 60 fps até tudo morrer; devolve os segundos simulados. */
function run(ps, h, dt = 1 / 60, max = 20) {
  let t = 0;
  while (!isFinished(ps) && t < max) { step(ps, dt, h); t += dt; for (const p of ps) assert.ok(finite(p), 'NaN/Infinity na física'); }
  return t;
}

test('com o mesmo rng, as mesmas partículas (determinístico)', () => {
  const a = createParticles({ width: 390, height: 844, rng: seeded(7) });
  const b = createParticles({ width: 390, height: 844, rng: seeded(7) });
  assert.deepEqual(a, b);
  const c = createParticles({ width: 390, height: 844, rng: seeded(8) });
  assert.notDeepEqual(a, c);
  step(a, 0.5, 844); step(b, 0.5, 844);
  assert.deepEqual(a, b);
});

test('a quantidade de confete acompanha a largura (70 no iPhone, 120 no iPad/computador)', () => {
  assert.equal(confettiPerCannon(320), PARAMS.perCannonSmall);
  assert.equal(confettiPerCannon(390), 70);
  assert.equal(confettiPerCannon(820), 120);
  assert.equal(confettiPerCannon(1920), 120);
  const mid = confettiPerCannon(624);
  assert.ok(mid > 70 && mid < 120);
  let prev = 0;
  for (let w = 200; w <= 2000; w += 37) { const n = confettiPerCannon(w); assert.ok(n >= prev); prev = n; }
  const count = (w, h) => createParticles({ width: w, height: h, rng: seeded(1) }).filter((p) => p.kind === 'confetti').length;
  assert.equal(count(390, 844), 140);
  assert.equal(count(820, 1180), 240);
  const sparks = createParticles({ width: 390, height: 844, rng: seeded(1) }).filter((p) => p.kind === 'spark');
  assert.equal(sparks.length, PARAMS.bursts * PARAMS.sparksPerBurst);
  assert.equal(new Set(sparks.map((p) => p.delay)).size, PARAMS.bursts);
});

test('formas, posições de partida e cores só da paleta (sem branco)', () => {
  for (const [w, h] of [[390, 844], [820, 1180], [1280, 800]]) {
    const ps = createParticles({ width: w, height: h, rng: seeded(w) });
    for (const p of ps) {
      assert.ok(COLORS.includes(p.color), p.color);
      assert.ok(finite(p));
      if (p.kind === 'confetti') {
        assert.ok(['rect', 'circle', 'heart'].includes(p.shape));
        assert.ok(p.y > h, 'sai de baixo');
        assert.ok(p.vy < 0, 'para cima');
        assert.ok(p.x < 0 ? p.vx > 0 : p.vx < 0, 'para dentro');
      } else {
        assert.equal(p.shape, 'line');
        assert.ok(p.y < h / 2, 'fogos na metade de cima');
        assert.ok(p.delay <= PARAMS.burstWindow, 'explosões nos primeiros 1,5 s');
      }
      assert.ok(p.delay + p.life <= PARAMS.maxSeconds + 1e-9);
    }
    assert.ok(new Set(ps.map((p) => p.shape)).size === 4, 'retângulos, círculos, corações e faíscas');
  }
  assert.ok(!COLORS.some((c) => /^#f{6}$/i.test(c)));
});

test('a física termina em tempo finito (~3 s) e nunca dá NaN, em qualquer ritmo de quadros', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.1]) {
    const ps = createParticles({ width: 820, height: 1180, rng: seeded(3) });
    const t = run(ps, 1180, dt);
    assert.ok(isFinished(ps));
    assert.ok(t <= PARAMS.maxSeconds + 0.2, `terminou em ${t}s`);
    assert.ok(t >= 2, 'não acaba cedo demais');
    for (const p of ps) assert.equal(alpha(p), 0);
  }
  // dt absurdo (aba que voltou depois de minutos), zero, negativo ou NaN: limitado, sem NaN
  const ps = createParticles({ width: 390, height: 844, rng: seeded(4) });
  for (const dt of [600, 0, -1, NaN, undefined]) step(ps, dt, 844);
  assert.ok(ps.every(finite));
  // tela "vazia" ou rng ruim não quebra
  const odd = createParticles({ width: 0, height: NaN, rng: () => NaN });
  assert.ok(odd.length > 0 && odd.every(finite));
  run(odd, 1);
});

test('confete sobe, depois cai; some só nos últimos 30% da vida', () => {
  const ps = createParticles({ width: 390, height: 844, rng: seeded(5) }).filter((p) => p.kind === 'confetti');
  const p = ps[0], y0 = p.y;
  let minY = y0;
  for (let i = 0; i < 60; i++) { step([p], 1 / 60, 844); minY = Math.min(minY, p.y); }
  assert.ok(minY < y0 - 300, 'subiu bastante');
  const q = { ...ps[1], age: ps[1].delay + ps[1].life * 0.5 };
  assert.equal(alpha(q), 1);
  q.age = q.delay + q.life * 0.85;
  assert.ok(alpha(q) > 0.4 && alpha(q) < 0.6);
  q.age = q.delay - 0.01; assert.equal(alpha(q), 0);
  q.age = q.delay + q.life; assert.equal(alpha(q), 0); assert.ok(isDead(q));
});

test('sem window (Node) ou com "reduzir movimento", launchCelebration não faz nada', () => {
  assert.equal(typeof launchCelebration(), 'function');
  launchCelebration()(); // cancelar o nada não quebra
  let created = 0;
  const win = { matchMedia: () => ({ matches: true }), document: { createElement: () => { created++; return {}; } } };
  const cancel = launchCelebration({ window: win });
  cancel();
  assert.equal(created, 0);
});
