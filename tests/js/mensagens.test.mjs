// Mensagens de parabéns da tela "Sessão concluída" (static/mensagens.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DONE_MESSAGES, pickDoneMessage, splitEmoji, streakText, scopeLine } from '../../static/mensagens.js';

const EMO = /\p{Extended_Pictographic}/u;

test('o banco tem mensagens únicas, com título e frase preenchidos e emoji no título', () => {
  assert.ok(DONE_MESSAGES.length >= 8);
  const ts = new Set(), ss = new Set();
  for (const m of DONE_MESSAGES) {
    assert.equal(typeof m.t, 'string'); assert.equal(typeof m.s, 'string');
    assert.ok(m.t.trim().length > 3 && m.s.trim().length > 3);
    const nEmo = splitEmoji(m.t).filter((p) => p.emoji).length;
    assert.ok(nEmo >= 1 && nEmo <= 2, `título com 1 ou 2 emojis: ${m.t}`);
    ts.add(m.t); ss.add(m.s);
  }
  assert.equal(ts.size, DONE_MESSAGES.length, 'títulos repetidos');
  assert.equal(ss.size, DONE_MESSAGES.length, 'frases repetidas');
  assert.ok(Object.isFrozen(DONE_MESSAGES) && Object.isFrozen(DONE_MESSAGES[0]));
});

test('os títulos não afirmam nada sobre o escopo (valem para tudo, matéria ou baralho)', () => {
  for (const { t } of DONE_MESSAGES) assert.doesNotMatch(t, /\b(tudo|todos|todas|de hoje|do dia)\b/i, t);
});

test('nenhum texto tem nome de pessoa nem HTML (o repositório é público)', () => {
  // palavras com inicial maiúscula fora do início da frase seriam nomes próprios
  const ALLOWED = new Set(['Parabéns', 'Missão', 'Arrasou', 'Que', 'Você', 'Mandou', 'Dever', 'Brilhou', 'Seu', 'Até', 'Descanse',
    'A', 'Cada', 'Hora', 'Constância', 'Mais', 'Respira', 'Cards', 'Hoje', 'Amanhã']);
  for (const { t, s } of DONE_MESSAGES) for (const txt of [t, s]) {
    assert.doesNotMatch(txt, /[<>&"]/);
    for (const w of txt.match(/\p{Lu}\p{L}*/gu) || []) assert.ok(ALLOWED.has(w), `palavra com maiúscula inesperada: ${w}`);
  }
  // e o próprio arquivo não cita ninguém além do que está no banco
  const src = readFileSync(new URL('../../static/mensagens.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /@|https?:/);
});

test('pickDoneMessage nunca repete o índice anterior e usa o rng injetado', () => {
  const n = DONE_MESSAGES.length;
  for (let last = 0; last < n; last++) {
    for (const r of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999999]) {
      const m = pickDoneMessage(last, () => r);
      assert.notEqual(m.index, last);
      assert.ok(m.index >= 0 && m.index < n);
      assert.equal(m.t, DONE_MESSAGES[m.index].t);
      assert.equal(m.s, DONE_MESSAGES[m.index].s);
    }
  }
  // rng determinístico: mesmo número, mesma mensagem
  assert.deepEqual(pickDoneMessage(3, () => 0.42), pickDoneMessage(3, () => 0.42));
  // sem índice anterior (ou inválido) qualquer uma serve, inclusive a 0
  assert.equal(pickDoneMessage(null, () => 0).index, 0);
  assert.equal(pickDoneMessage(-1, () => 0).index, 0);
  assert.equal(pickDoneMessage(99, () => 0).index, 0);
  assert.equal(pickDoneMessage('2', () => 0).index, 0);
  assert.equal(pickDoneMessage(undefined, () => 0.999999).index, n - 1);
  // rng fora da faixa não quebra
  for (const r of [1, 5, -1, NaN]) { const m = pickDoneMessage(0, () => r); assert.ok(m.index > 0 && m.index < n); }
});

test('pickDoneMessage cobre todas as outras mensagens, sem viés', () => {
  const n = DONE_MESSAGES.length, seen = new Set();
  for (let i = 0; i < n - 1; i++) seen.add(pickDoneMessage(4, () => (i + 0.5) / (n - 1)).index);
  assert.equal(seen.size, n - 1);
  assert.ok(!seen.has(4));
  // com Math.random de verdade, em muitas rodadas encadeadas nunca sai a mesma duas vezes seguidas
  let last = null;
  for (let i = 0; i < 2000; i++) { const m = pickDoneMessage(last); assert.notEqual(m.index, last); last = m.index; }
  // com uma só mensagem, ela é a resposta (não há outra)
  assert.equal(pickDoneMessage(0, () => 0.5, [{ t: 'a', s: 'b' }]).index, 0);
});

test('splitEmoji separa os emojis (inclusive ZWJ, tom de pele e bandeira) do texto', () => {
  assert.deepEqual(splitEmoji('Parabéns!! 🎉'), [{ text: 'Parabéns!! ', emoji: false }, { text: '🎉', emoji: true }]);
  assert.deepEqual(splitEmoji('a 👩‍⚕️ b 👍🏽 c 🇧🇷'.normalize()).filter((p) => p.emoji).map((p) => p.text), ['👩‍⚕️', '👍🏽', '🇧🇷']);
  assert.deepEqual(splitEmoji('Dever ✨💫'), [{ text: 'Dever ', emoji: false }, { text: '✨', emoji: true }, { text: '💫', emoji: true }]);
  assert.deepEqual(splitEmoji('sem emoji'), [{ text: 'sem emoji', emoji: false }]);
  assert.deepEqual(splitEmoji(''), []);
  for (const { t, s } of DONE_MESSAGES) {
    assert.equal(splitEmoji(t).map((p) => p.text).join(''), t);
    assert.equal(splitEmoji(s).map((p) => p.text).join(''), s);
    for (const p of splitEmoji(t + s)) if (!p.emoji) assert.doesNotMatch(p.text, EMO, `emoji fora do span: ${p.text}`);
  }
});

test('streakText só aparece a partir de 2 dias', () => {
  assert.equal(streakText(2), '🔥 2 dias seguidos');
  assert.equal(streakText(15), '🔥 15 dias seguidos');
  for (const n of [0, 1, -3, 2.5, NaN, null, undefined, '3']) assert.equal(streakText(n), '');
});

test('scopeLine diz o escopo certo', () => {
  assert.equal(scopeLine('all'), 'Você finalizou os cards de hoje!');
  assert.equal(scopeLine('m'), 'Você finalizou os cards de hoje desta matéria.');
  assert.equal(scopeLine('d'), 'Você finalizou os cards de hoje deste baralho.');
});
