// Mensagens de parabéns da tela "Sessão concluída" (módulo sem dependências; testado no Node).
// Regra dos títulos (t): não dizem nada sobre o escopo ("tudo", "de hoje"), porque a mesma mensagem
// aparece ao terminar o estudo geral, uma matéria ou um baralho. A linha do escopo é fixa, na tela.
// Sem nome de pessoa: o repositório é público.
export const DONE_MESSAGES = Object.freeze([
  { t: 'Parabéns!! 🎉', s: 'Seu cérebro agradece. Até amanhã! ✨' },
  { t: 'Missão cumprida! 🌸', s: 'Descanse, você mereceu 💗' },
  { t: 'Arrasou! 🎀', s: 'A memória agradece 💫' },
  { t: 'Que capricho! ✨', s: 'Cada revisão deixa a memória mais forte 💖' },
  { t: 'Você é demais! 🌷', s: 'Hora de uma pausa merecida ☕' },
  { t: 'Mandou bem! 🥳', s: 'Constância é o segredo, e você está mandando bem 💪' },
  { t: 'Que orgulho! 🦋', s: 'Mais um passo firme rumo às suas metas 🌙' },
  { t: 'Dever cumprido! 💐', s: 'Respira e relaxa, o resto fica para a próxima revisão 💫' },
  { t: 'Brilhou hoje! ⭐', s: 'Cards em dia e cabeça tranquila 🍓' },
  { t: 'Parabéns, estudiosa! 📚', s: 'Hoje você fez a sua parte. Amanhã tem mais 🌟' },
].map(Object.freeze));

/**
 * Sorteia uma mensagem, nunca a de índice `lastIndex` (quando há mais de uma).
 * `rng` devolve um número em [0, 1), como Math.random. Devolve { index, t, s }.
 */
export function pickDoneMessage(lastIndex, rng = Math.random, list = DONE_MESSAGES) {
  const n = list.length;
  if (!n) throw new Error('sem mensagens');
  const last = Number.isInteger(lastIndex) && lastIndex >= 0 && lastIndex < n ? lastIndex : -1;
  const r = Math.min(Math.max(Number(rng()) || 0, 0), 0.999999999);
  let index;
  if (n === 1 || last < 0) index = Math.floor(r * n);
  else { index = Math.floor(r * (n - 1)); if (index >= last) index++; } // pula o último sem viciar o sorteio
  return { index, t: list[index].t, s: list[index].s };
}

// um emoji = pictográfico (com tom de pele, seletor de variação e ZWJ) ou bandeira
const EMOJI_RE = /(\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|️|⃣)*(?:‍\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|️)*)*)/u;

/** Separa texto e emojis, para a tela marcar os emojis como decorativos: [{ text, emoji }]. */
export function splitEmoji(str) {
  return String(str ?? '').split(EMOJI_RE).filter((p) => p !== '').map((p) => ({ text: p, emoji: EMOJI_RE.test(p) && p.replace(EMOJI_RE, '') === '' }));
}

/** "🔥 N dias seguidos" para N >= 2; '' para menos (1 dia não é sequência). */
export function streakText(n) {
  return Number.isInteger(n) && n >= 2 ? `🔥 ${n} dias seguidos` : '';
}

/** Linha fixa e correta para o escopo do estudo: 'all' | 'm' (matéria) | 'd' (baralho). */
export function scopeLine(t) {
  return t === 'm' ? 'Você finalizou os cards de hoje desta matéria.'
    : t === 'd' ? 'Você finalizou os cards de hoje deste baralho.'
    : 'Você finalizou os cards de hoje!';
}
