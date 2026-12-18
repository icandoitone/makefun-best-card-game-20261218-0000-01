// Moonlantern Duel — The Tidekeeper's Hand.
// An original browser card duel: Sera, keeper of the moon-lanterns, against
// Corvane, the Drowned Cartographer, on a harbour table at moonrise.
// Everything is drawn on canvas and every sound is synthesized with WebAudio:
// no assets, no libraries, no network requests.
//
// Rules in one breath: both duelists start at 30 life with a 26-card deck and
// a hand of 5. Each round your Moonlight grows (3, 4, 5 ... up to 8) and
// refills; click cards to play them. Cards belong to three suits — Moon,
// Tide and Star — and playing a second card of a suit you already played this
// turn triggers Resonance: +2 power to that card. Shield absorbs damage,
// Burn ticks at the start of the victim's turn, Freeze steals Moonlight.
// Every fourth round the tide rises and Corvane hits harder. First to 0 loses.

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // title | table | win | loss (screenshot scenes)

// ---- deterministic-ish randomness (seeded for screenshots) ------------------
let seed = (parseInt(params.get('seed') || '0', 10) || (Math.random() * 1e9)) >>> 0;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---- card pool --------------------------------------------------------------
// suit: moon | tide | star. Fields: cost, dmg, shield, heal, draw, burn,
// freeze, drain (heal for damage dealt). glyph is drawn big on the card.
const SUITS = {
  moon: { name: 'Moon', glyph: '☾', color: '#ffd97a', deep: '#8a5a12', bg: '#3a2c10' },
  tide: { name: 'Tide', glyph: '≈', color: '#6fe3d4', deep: '#0f5f5c', bg: '#0b2f33' },
  star: { name: 'Star', glyph: '✦', color: '#c9a7ff', deep: '#5b3a9e', bg: '#241544' },
};
const POOL = [
  { id: 'crescent', name: 'Crescent Slash', suit: 'moon', cost: 1, dmg: 4, glyph: '☾', text: 'Deal 4 damage.' },
  { id: 'lantern', name: 'Lantern Guard', suit: 'moon', cost: 1, shield: 6, glyph: '🏮', text: 'Gain 6 Shield.' },
  { id: 'moonwell', name: 'Moonwell', suit: 'moon', cost: 2, heal: 6, draw: 1, glyph: '🌕', text: 'Heal 6. Draw 1.' },
  { id: 'eclipse', name: 'Eclipse Brand', suit: 'moon', cost: 2, dmg: 3, burn: 3, glyph: '🌑', text: 'Deal 3. Burn 3.' },
  { id: 'fullmoon', name: 'Full Moon Wrath', suit: 'moon', cost: 4, dmg: 10, glyph: '🌝', text: 'Deal 10 damage.' },
  { id: 'riptide', name: 'Riptide Jab', suit: 'tide', cost: 0, dmg: 2, glyph: '🌊', text: 'Deal 2 damage.' },
  { id: 'undertow', name: 'Undertow', suit: 'tide', cost: 2, dmg: 5, freeze: 2, glyph: '🌀', text: 'Deal 5. Freeze 2.' },
  { id: 'tidalwall', name: 'Tidal Wall', suit: 'tide', cost: 2, shield: 9, glyph: '🐚', text: 'Gain 9 Shield.' },
  { id: 'secondwave', name: 'Second Wave', suit: 'tide', cost: 1, draw: 2, glyph: '💧', text: 'Draw 2 cards.' },
  { id: 'maelstrom', name: 'Maelstrom', suit: 'tide', cost: 4, dmg: 7, draw: 1, glyph: '🌪', text: 'Deal 7. Draw 1.' },
  { id: 'spark', name: 'Star Spark', suit: 'star', cost: 1, dmg: 3, draw: 1, glyph: '✨', text: 'Deal 3. Draw 1.' },
  { id: 'comet', name: 'Comet Fall', suit: 'star', cost: 3, dmg: 8, glyph: '☄', text: 'Deal 8 damage.' },
  { id: 'nova', name: 'Nova Sigil', suit: 'star', cost: 2, shield: 4, dmg: 4, glyph: '🔯', text: 'Deal 4. Gain 4 Shield.' },
  { id: 'stardrain', name: 'Star Drain', suit: 'star', cost: 2, dmg: 4, drain: 1, glyph: '⭐', text: 'Deal 4. Heal for damage dealt.' },
  { id: 'wish', name: 'Wishing Star', suit: 'star', cost: 1, heal: 4, draw: 1, glyph: '🌠', text: 'Heal 4. Draw 1.' },
];
const byId = Object.fromEntries(POOL.map(c => [c.id, c]));
const DECK_RECIPE = ['crescent', 'crescent', 'lantern', 'lantern', 'moonwell', 'eclipse', 'fullmoon',
  'riptide', 'riptide', 'undertow', 'undertow', 'tidalwall', 'secondwave', 'secondwave', 'maelstrom',
  'spark', 'spark', 'comet', 'nova', 'nova', 'stardrain', 'wish', 'crescent', 'lantern', 'undertow', 'spark'];

// ---- game state -------------------------------------------------------------
let S = null;
function newDuelist(name, title) {
  return { name, title, life: 30, maxLife: 30, shield: 0, burn: 0, freeze: 0,
    energy: 0, maxEnergy: 3, hand: [], deck: shuffle([...DECK_RECIPE]), discard: [] };
}
function newGame() {
  S = { screen: 'play', round: 1, turn: 'player', busy: false, log: [], floaters: [],
    particles: [], playedSuits: [], hover: -1, banner: '', bannerT: 0, shake: 0,
    stats: { dealt: 0, taken: 0, cards: 0, combos: 0 }, lastPlayed: null, aiTimer: 0,
    player: newDuelist('Sera', 'the Tidekeeper'), foe: newDuelist('Corvane', 'the Drowned Cartographer') };
  draw(S.player, 5); draw(S.foe, 5);
  startTurn('player');
  log('Moonrise. Sera lights the first lantern — your move.');
}
function log(msg) { S.log.push(msg); if (S.log.length > 4) S.log.shift(); statusEl.textContent = msg; }
function draw(d, n) {
  for (let i = 0; i < n; i++) {
    if (d.deck.length === 0) { d.deck = shuffle(d.discard.splice(0)); if (!d.deck.length) return; }
    if (d.hand.length < 8) d.hand.push(d.deck.pop()); else d.discard.push(d.deck.pop());
  }
}
function banner(text) { S.banner = text; S.bannerT = 1.6; }

function startTurn(who) {
  const d = who === 'player' ? S.player : S.foe;
  S.turn = who; S.playedSuits = [];
  if (d.burn > 0) {
    const b = d.burn; d.burn = Math.max(0, d.burn - 1);
    hurt(d, b, who === 'player' ? 'foe' : 'player', '🔥');
    log(`${d.name} burns for ${b}.`);
    if (checkEnd()) return;
  }
  d.maxEnergy = Math.min(8, 2 + S.round);
  d.energy = Math.max(0, d.maxEnergy - d.freeze);
  if (d.freeze > 0) { log(`${d.name} is frozen — ${d.freeze} Moonlight lost.`); d.freeze = 0; }
  if (S.round > 1 || who === 'foe') draw(d, 1);
  banner(who === 'player' ? `Round ${S.round} — your turn` : `Round ${S.round} — Corvane moves`);
}
function hurt(d, amount, from, icon) {
  let left = amount;
  if (d.shield > 0) { const absorbed = Math.min(d.shield, left); d.shield -= absorbed; left -= absorbed; }
  d.life -= left;
  const x = d === S.player ? 150 : 150, y = d === S.player ? 560 : 92;
  floater(x + 40, y, `-${amount}${icon || ''}`, left > 0 ? '#ff7a6b' : '#9fd8ff');
  burst(x + 40, y + 10, left > 0 ? '#ff9a5c' : '#9fd8ff', 14);
  if (d === S.player) { S.stats.taken += amount; S.shake = Math.max(S.shake, 6); }
  else S.stats.dealt += amount;
  return left;
}
function floater(x, y, text, color) { S.floaters.push({ x, y, text, color, t: 0 }); }
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) S.particles.push({ x, y, vx: (rnd() - 0.5) * 260, vy: (rnd() - 0.8) * 260,
    t: 0, life: 0.5 + rnd() * 0.6, color, r: 2 + rnd() * 3 });
}

// Play hand[index] for `who`. Returns true if the card was played.
function playCard(who, index) {
  const me = who === 'player' ? S.player : S.foe;
  const foe = who === 'player' ? S.foe : S.player;
  const card = byId[me.hand[index]];
  if (!card || card.cost > me.energy) return false;
  me.hand.splice(index, 1); me.discard.push(card.id); me.energy -= card.cost;
  const resonance = S.playedSuits.includes(card.suit);
  S.playedSuits.push(card.suit);
  const bonus = resonance ? 2 : 0;
  if (resonance && who === 'player') S.stats.combos++;
  if (who === 'player') S.stats.cards++;
  S.lastPlayed = { card, who, t: 0 };
  const tideBonus = (who === 'foe' && card.dmg) ? Math.floor((S.round - 1) / 4) : 0;
  const parts = [];
  if (card.dmg) {
    const dealt = hurt(foe, card.dmg + bonus + tideBonus, who);
    parts.push(`${card.dmg + bonus + tideBonus} damage`);
    if (card.drain && dealt > 0) { me.life = Math.min(me.maxLife, me.life + dealt); parts.push(`heals ${dealt}`); }
    sfx(card.dmg >= 8 ? 'boom' : 'hit');
  }
  if (card.shield) { me.shield += card.shield + bonus; parts.push(`+${card.shield + bonus} Shield`); sfx('shield'); }
  if (card.heal) { me.life = Math.min(me.maxLife, me.life + card.heal + bonus); parts.push(`heals ${card.heal + bonus}`); sfx('heal'); }
  if (card.burn) { foe.burn += card.burn; parts.push(`Burn ${card.burn}`); sfx('burn'); }
  if (card.freeze) { foe.freeze += card.freeze; parts.push(`Freeze ${card.freeze}`); sfx('freeze'); }
  if (card.draw) { draw(me, card.draw); parts.push(`draws ${card.draw}`); sfx('draw'); }
  log(`${me.name} plays ${card.name}${resonance ? ' — Resonance!' : ''} (${parts.join(', ')}).`);
  checkEnd();
  return true;
}
function checkEnd() {
  if (S.foe.life <= 0 && S.player.life > 0) { S.screen = 'win'; sfx('win'); return true; }
  if (S.player.life <= 0) { S.screen = 'loss'; sfx('lose'); return true; }
  return false;
}
function endTurn() {
  if (S.screen !== 'play' || S.turn !== 'player' || S.busy) return;
  S.busy = true; S.aiTimer = 0.7;
  startTurn('foe');
  if (S.screen !== 'play') S.busy = false;
}
// Corvane's brain: greedy, favours lethal, shields when hurt, combos when free.
function aiStep() {
  const me = S.foe;
  let best = -1, bestScore = -1;
  me.hand.forEach((id, i) => {
    const c = byId[id];
    if (c.cost > me.energy) return;
    let score = (c.dmg || 0) * 2 + (c.shield || 0) + (c.heal || 0) * (me.life < 14 ? 1.6 : 0.5)
      + (c.draw || 0) * 2.5 + (c.burn || 0) * 1.5 + (c.freeze || 0) * 1.5 - c.cost;
    if (S.playedSuits.includes(c.suit)) score += 3;
    if (c.dmg && c.dmg + (S.playedSuits.includes(c.suit) ? 2 : 0) >= S.player.life + S.player.shield) score += 100;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  if (best === -1) { // done: hand back
    S.round++; S.busy = false;
    if (S.round % 4 === 1 && S.round > 1) log('🌊 The tide rises — Corvane hits harder now.');
    startTurn('player');
    return;
  }
  playCard('foe', best);
  if (S.screen !== 'play') { S.busy = false; return; }
  S.aiTimer = 0.85;
}

// ---- WebAudio synth ---------------------------------------------------------
let AC = null, muted = false;
function sfx(kind) {
  if (muted || SHOT) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime;
    const tone = (f0, f1, dur, type, vol) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
    };
    if (kind === 'hit') tone(220, 70, 0.18, 'square', 0.12);
    else if (kind === 'boom') { tone(140, 40, 0.45, 'sawtooth', 0.2); tone(70, 30, 0.5, 'sine', 0.25); }
    else if (kind === 'shield') tone(520, 780, 0.2, 'sine', 0.12);
    else if (kind === 'heal') { tone(440, 660, 0.25, 'sine', 0.1); }
    else if (kind === 'burn') tone(300, 900, 0.3, 'sawtooth', 0.06);
    else if (kind === 'freeze') tone(1200, 500, 0.3, 'triangle', 0.12);
    else if (kind === 'draw') tone(700, 1050, 0.12, 'triangle', 0.08);
    else if (kind === 'play') tone(392, 587, 0.14, 'triangle', 0.1);
    else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.35, 'triangle', 0.14), i * 140));
    else if (kind === 'lose') [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, f * 0.94, 0.4, 'sine', 0.14), i * 170));
  } catch (e) { /* audio is optional */ }
}

// ---- drawing helpers --------------------------------------------------------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(str, x, y, size, color, align = 'left', weight = '700', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, lh, size, color) {
  ctx.font = `600 ${size}px Georgia, serif`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = str.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line.trim(), x, yy); yy += lh; line = ''; }
    line += word + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
  return yy;
}
const stars = Array.from({ length: 130 }, () => ({ x: rnd() * W, y: rnd() * 300, r: rnd() * 1.8 + 0.4, p: rnd() * 6.28 }));

function drawBackdrop(t) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0e2e'); sky.addColorStop(0.45, '#16204d'); sky.addColorStop(1, '#0d2b33');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 0.7 + s.p));
    ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // moon with halo, top right
  const halo = ctx.createRadialGradient(1140, 86, 10, 1140, 86, 150);
  halo.addColorStop(0, 'rgba(255,233,170,0.5)'); halo.addColorStop(1, 'rgba(255,233,170,0)');
  ctx.fillStyle = halo; ctx.fillRect(970, -80, 340, 340);
  ctx.fillStyle = '#ffeec0'; ctx.beginPath(); ctx.arc(1140, 86, 42, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f2d894'; ctx.beginPath(); ctx.arc(1126, 74, 8, 0, 6.29); ctx.arc(1154, 98, 6, 0, 6.29); ctx.fill();
  // sea shimmer band
  ctx.fillStyle = 'rgba(24,80,96,0.55)'; ctx.fillRect(0, 196, W, 46);
  ctx.strokeStyle = 'rgba(160,230,220,0.25)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 204 + (i % 5) * 8, x = ((i * 173 + t * 22) % (W + 120)) - 60;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34 + (i % 3) * 14, y); ctx.stroke();
  }
  // wooden table
  const wood = ctx.createLinearGradient(0, 240, 0, H);
  wood.addColorStop(0, '#5a3a20'); wood.addColorStop(0.5, '#6e4726'); wood.addColorStop(1, '#4a2d16');
  ctx.fillStyle = wood; ctx.fillRect(0, 242, W, H - 242);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 3;
  for (let y = 300; y < H; y += 58) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // teal felt oval
  const felt = ctx.createRadialGradient(640, 430, 80, 640, 430, 560);
  felt.addColorStop(0, '#17706b'); felt.addColorStop(0.75, '#0f565c'); felt.addColorStop(1, '#0a3d44');
  ctx.fillStyle = felt; ctx.beginPath(); ctx.ellipse(640, 432, 545, 196, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(640, 432, 512, 176, 0, 0, 6.29); ctx.stroke();
  drawLantern(56, 330, t); drawLantern(1224, 330, t + 2);
}
function drawLantern(x, y, t) {
  const flicker = 0.85 + 0.15 * Math.sin(t * 7 + x);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 105);
  glow.addColorStop(0, `rgba(255,190,90,${0.55 * flicker})`); glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow; ctx.fillRect(x - 110, y - 110, 220, 220);
  ctx.fillStyle = '#2b1c10'; rr(x - 17, y - 34, 34, 68, 8); ctx.fill();
  ctx.fillStyle = `rgba(255,${140 + Math.round(70 * flicker)},70,0.95)`; rr(x - 11, y - 26, 22, 52, 6); ctx.fill();
  ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.ellipse(x, y + 4, 5, 11, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(x - 17, y - 34, 34, 68, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.lineTo(x, y - 52); ctx.stroke();
}

// Stylised duelist portraits, drawn from shapes (no assets).
function drawPortrait(x, y, r, who, t) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.clip();
  const bg = ctx.createLinearGradient(x, y - r, x, y + r);
  if (who === 'player') { bg.addColorStop(0, '#2a4d7f'); bg.addColorStop(1, '#12294d'); }
  else { bg.addColorStop(0, '#3d2456'); bg.addColorStop(1, '#170f2e'); }
  ctx.fillStyle = bg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const bob = Math.sin(t * 1.6 + (who === 'player' ? 0 : 2)) * 2;
  // shoulders / cloak
  ctx.fillStyle = who === 'player' ? '#0f5f5c' : '#241544';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.95 + bob, r * 0.78, r * 0.62, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = who === 'player' ? '#ffd97a' : '#c9a7ff';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.72 + bob, r * 0.16, r * 0.2, 0, 0, 6.29); ctx.fill(); // clasp
  // face
  ctx.fillStyle = who === 'player' ? '#f2c49b' : '#b9c4d6';
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.08 + bob, r * 0.42, r * 0.5, 0, 0, 6.29); ctx.fill();
  if (who === 'player') {
    // teal hood + hair + circlet
    ctx.fillStyle = '#0f5f5c';
    ctx.beginPath(); ctx.arc(x, y - r * 0.16 + bob, r * 0.56, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = '#5a3418';
    ctx.beginPath(); ctx.ellipse(x - r * 0.4, y + r * 0.18 + bob, r * 0.13, r * 0.42, 0.15, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + r * 0.4, y + r * 0.18 + bob, r * 0.13, r * 0.42, -0.15, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y - r * 0.2 + bob, r * 0.44, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    text('☾', x, y - r * 0.58 + bob, r * 0.34, '#ffd97a', 'center');
  } else {
    // wide cartographer's hat + beard
    ctx.fillStyle = '#1c1233';
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.42 + bob, r * 0.72, r * 0.2, -0.06, 0, 6.29); ctx.fill();
    rr(x - r * 0.4, y - r * 0.92 + bob, r * 0.8, r * 0.55, 10); ctx.fill();
    ctx.fillStyle = '#c9a7ff'; ctx.fillRect(x - r * 0.4, y - r * 0.5 + bob, r * 0.8, r * 0.1);
    ctx.fillStyle = '#8fa3bd';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.34 + bob, r * 0.34, r * 0.34, 0, 0, Math.PI); ctx.fill();
  }
  // eyes + mouth
  ctx.fillStyle = '#1a1426';
  ctx.beginPath(); ctx.arc(x - r * 0.16, y - r * 0.1 + bob, r * 0.05, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.16, y - r * 0.1 + bob, r * 0.05, 0, 6.29); ctx.fill();
  ctx.strokeStyle = who === 'player' ? '#a55a3a' : '#5a6a80'; ctx.lineWidth = 3;
  ctx.beginPath();
  if (who === 'player') ctx.arc(x, y + r * 0.1 + bob, r * 0.14, 0.25, Math.PI - 0.25);
  else { ctx.moveTo(x - r * 0.12, y + r * 0.16 + bob); ctx.lineTo(x + r * 0.12, y + r * 0.12 + bob); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = who === 'player' ? '#ffd97a' : '#c9a7ff'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.stroke();
}

// ---- cards ------------------------------------------------------------------
const CARD_W = 148, CARD_H = 208;
function drawCard(x, y, card, opts = {}) {
  const s = SUITS[card.suit];
  ctx.save();
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  if (opts.scale) ctx.scale(opts.scale, opts.scale);
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = opts.lift ? 26 : 12; ctx.shadowOffsetY = opts.lift ? 14 : 6;
  const body = ctx.createLinearGradient(0, -CARD_H / 2, 0, CARD_H / 2);
  body.addColorStop(0, '#fdf6e0'); body.addColorStop(1, '#e8d9b0');
  ctx.fillStyle = body; rr(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 14); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.playable ? s.color : '#8a7a52'; ctx.lineWidth = opts.playable ? 4 : 2.5;
  rr(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 14); ctx.stroke();
  // suit art panel
  const panel = ctx.createLinearGradient(0, -CARD_H / 2 + 34, 0, 6);
  panel.addColorStop(0, s.bg); panel.addColorStop(1, s.deep);
  ctx.fillStyle = panel; rr(-CARD_W / 2 + 8, -CARD_H / 2 + 36, CARD_W - 16, 74, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(card.glyph, 0, -CARD_H / 2 + 74, 46, '#ffffff', 'center');
  text(s.glyph, CARD_W / 2 - 20, -CARD_H / 2 + 52, 20, s.color, 'center');
  // name banner
  text(card.name, 10, -CARD_H / 2 + 20, card.name.length > 15 ? 15.5 : 17.5, '#33270f', 'center');
  // effect text
  wrap(card.text, 0, 34, CARD_W - 26, 19, 15, '#4a3a1c');
  if (opts.resonance) text('✦ Resonance +2', 0, 66, 14, '#b06a00', 'center');
  // cost orb (Moonlight)
  ctx.fillStyle = opts.affordable === false ? '#7a7a8a' : '#2a4d9e';
  ctx.beginPath(); ctx.arc(-CARD_W / 2 + 4, -CARD_H / 2 + 4, 19, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#ffeec0'; ctx.lineWidth = 2.5; ctx.stroke();
  text(String(card.cost), -CARD_W / 2 + 4, -CARD_H / 2 + 5, 22, '#ffffff', 'center');
  text('☾', -CARD_W / 2 + 4, -CARD_H / 2 - 22, 13, '#ffeec0', 'center');
  // value badges: damage bottom-left, shield/heal bottom-right
  if (card.dmg) badge(-CARD_W / 2 + 22, CARD_H / 2 - 20, '⚔', card.dmg, '#b03a2a');
  const def = card.shield ? ['🛡', card.shield, '#2a6a9e'] : card.heal ? ['💚', card.heal, '#2a8a4a'] : null;
  if (def) badge(CARD_W / 2 - 22, CARD_H / 2 - 20, def[0], def[1], def[2]);
  if (opts.key) text(String(opts.key), 0, CARD_H / 2 - 20, 14, '#8a7a52', 'center');
  if (opts.dim) { ctx.fillStyle = 'rgba(10,10,30,0.45)'; rr(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 14); ctx.fill(); }
  ctx.restore();
}
function badge(x, y, icon, val, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 17, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fdf6e0'; ctx.lineWidth = 2; ctx.stroke();
  text(`${val}`, x, y + 1, 19, '#ffffff', 'center');
  text(icon, x, y - 26, 15, color, 'center');
}
function drawCardBack(x, y, rot, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  const g = ctx.createLinearGradient(0, -70, 0, 70);
  g.addColorStop(0, '#2a3a7f'); g.addColorStop(1, '#141c44');
  ctx.fillStyle = g; rr(-52, -74, 104, 148, 12); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(-52, -74, 104, 148, 12); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.5)'; ctx.lineWidth = 1.5; rr(-42, -64, 84, 128, 9); ctx.stroke();
  text('☾', 0, -12, 52, '#ffd97a', 'center');
  text('≈ ✦ ≈', 0, 30, 17, '#6fe3d4', 'center');
  ctx.restore();
}

// ---- HUD --------------------------------------------------------------------
function drawDuelistHud(d, who, t) {
  const top = who === 'foe';
  if (!top) {
    // player: portrait + life + pips stacked bottom-left, clear of the hand
    drawPortrait(82, 586, 50, who, t);
    text(d.name, 82, 652, 22, '#fdf6e0', 'center');
    const frac = Math.max(0, d.life / d.maxLife);
    ctx.fillStyle = '#3a1420'; rr(14, 666, 150, 20, 10); ctx.fill();
    ctx.fillStyle = frac > 0.35 ? '#e84a5c' : '#ff7a3c';
    if (frac > 0) { rr(14, 666, Math.max(20, 150 * frac), 20, 10); ctx.fill(); }
    text(`♥ ${Math.max(0, d.life)}/${d.maxLife}`, 89, 677, 15, '#ffffff', 'center');
    for (let i = 0; i < d.maxEnergy; i++) {
      const x = 30 + i * 26, y = 706;
      ctx.fillStyle = i < d.energy ? '#ffd97a' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x, y, 10, 0, 6.29); ctx.fill();
      text('☾', x, y + 1, 12, i < d.energy ? '#8a5a12' : 'rgba(255,255,255,0.4)', 'center');
    }
    let cx = 176;
    const chip = (label, color) => {
      ctx.font = '700 15px Georgia, serif';
      const w = ctx.measureText(label).width + 20;
      ctx.fillStyle = 'rgba(8,10,28,0.78)'; rr(cx, 660, w, 27, 13); ctx.fill();
      ctx.strokeStyle = 'rgba(201,162,77,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
      text(label, cx + w / 2, 674, 15, color, 'center'); cx += w + 8;
    };
    if (d.shield > 0) chip(`🛡 Shield ${d.shield}`, '#9fd8ff');
    if (d.burn > 0) chip(`🔥 Burn ${d.burn}`, '#ffb03c');
    if (d.freeze > 0) chip(`❄ Freeze ${d.freeze}`, '#bfeaff');
    text(`☾ ${d.energy}/${d.maxEnergy}`, 196, 706, 15, '#ffeec0');
    text(`🂠 Deck ${d.deck.length} · Discard ${d.discard.length}`, 82, 514, 15, '#cfd8ea', 'center');
    return;
  }
  // foe: portrait + panel top-left, clear of the fanned card backs
  drawPortrait(82, 92, 50, who, t);
  const bx = 150, bw = 252, by = 44;
  ctx.fillStyle = 'rgba(8,10,28,0.78)'; rr(bx - 12, by - 12, bw + 132, 118, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  text(d.name, bx, by + 4, 25, '#fdf6e0');
  text(d.title, bx, by + 28, 14.5, '#b9c4d6', 'left', 'italic 600');
  const frac = Math.max(0, d.life / d.maxLife);
  ctx.fillStyle = '#3a1420'; rr(bx, by + 42, bw, 22, 11); ctx.fill();
  const lg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  lg.addColorStop(0, frac > 0.35 ? '#e84a5c' : '#ff7a3c'); lg.addColorStop(1, '#ff8a7a');
  ctx.fillStyle = lg; if (frac > 0) { rr(bx, by + 42, Math.max(22, bw * frac), 22, 11); ctx.fill(); }
  text(`♥ ${Math.max(0, d.life)} / ${d.maxLife}`, bx + bw / 2, by + 54, 17, '#ffffff', 'center');
  let cx = bx;
  const chip = (label, color) => {
    ctx.font = '700 14.5px Georgia, serif';
    const w = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; rr(cx, by + 72, w, 25, 12); ctx.fill();
    text(label, cx + w / 2, by + 85, 14.5, color, 'center'); cx += w + 7;
  };
  if (d.shield > 0) chip(`🛡 ${d.shield}`, '#9fd8ff');
  if (d.burn > 0) chip(`🔥 Burn ${d.burn}`, '#ffb03c');
  if (d.freeze > 0) chip(`❄ ${d.freeze}`, '#bfeaff');
  chip(`🂠 Deck ${d.deck.length} · Discard ${d.discard.length}`, '#cfd8ea');
  text('Moonlight', bx + bw + 18, by + 2, 13.5, '#ffeec0');
  for (let i = 0; i < d.maxEnergy; i++) {
    const x = bx + bw + 30 + (i % 4) * 27, y = by + 28 + Math.floor(i / 4) * 30;
    ctx.fillStyle = i < d.energy ? '#ffd97a' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(x, y, 11, 0, 6.29); ctx.fill();
    text('☾', x, y + 1, 13, i < d.energy ? '#8a5a12' : 'rgba(255,255,255,0.4)', 'center');
  }
}

function handLayout(n) {
  const spacing = n <= 5 ? 158 : Math.min(158, 820 / (n - 1));
  const startX = 672 - spacing * (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: startX + i * spacing, y: 600, rot: (i - (n - 1) / 2) * 0.035 }));
}

function drawTable(t, dt) {
  drawBackdrop(t);
  const p = S.player, f = S.foe;
  // foe hand backs, fanned top-centre
  const fn = f.hand.length;
  for (let i = 0; i < fn; i++) {
    const x = 724 + (i - (fn - 1) / 2) * 90;
    drawCardBack(x, 92, (i - (fn - 1) / 2) * 0.07, 0.92);
  }
  text(`Corvane's hand · ${fn} cards`, 724, 186, 16, 'rgba(253,246,224,0.85)', 'center');
  drawDuelistHud(f, 'foe', t);
  drawDuelistHud(p, 'player', t);
  // centre: last played card ghost + round marker
  if (S.lastPlayed && S.lastPlayed.t < 2.2) {
    const a = S.lastPlayed.t < 1.7 ? 1 : 1 - (S.lastPlayed.t - 1.7) / 0.5;
    ctx.globalAlpha = a;
    drawCard(640, 408, S.lastPlayed.card, { scale: 0.82, affordable: true });
    ctx.globalAlpha = 1;
    text(S.lastPlayed.who === 'player' ? 'You played' : 'Corvane played', 640, 300, 17, '#ffeec0', 'center');
  } else {
    text('☾', 640, 392, 64, 'rgba(255,217,122,0.28)', 'center');
    text(`Round ${S.round}`, 640, 448, 24, 'rgba(253,246,224,0.9)', 'center');
    if (S.round >= 5) text(`🌊 tide rises: Corvane +${Math.floor((S.round - 1) / 4)} damage`, 640, 476, 16, '#6fe3d4', 'center');
  }
  // log, right side
  ctx.fillStyle = 'rgba(8,10,28,0.62)'; rr(918, 252, 336, 128, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  text('📜 Duel log', 936, 272, 16, '#ffd97a');
  let ly = 296;
  S.log.slice(-3).forEach((line, i, arr) => {
    ctx.font = '600 14.5px Georgia, serif';
    ctx.fillStyle = i === arr.length - 1 ? '#fdf6e0' : 'rgba(207,216,234,0.72)';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const words = line.split(' '); let cur = '';
    for (const w of words) {
      if (ctx.measureText(cur + w).width > 300 && cur) { ctx.fillText(cur.trim(), 936, ly); ly += 19; cur = ''; }
      cur += w + ' ';
    }
    if (cur.trim()) { ctx.fillText(cur.trim(), 936, ly); ly += 23; }
  });
  // resonance tracker, left of felt
  ctx.fillStyle = 'rgba(8,10,28,0.62)'; rr(26, 252, 196, 128, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.45)'; ctx.stroke();
  text('✦ Resonance', 44, 272, 16, '#ffd97a');
  text('2nd card of a suit', 44, 296, 14, '#cfd8ea', 'left', '600');
  text('this turn: +2 power', 44, 316, 14, '#cfd8ea', 'left', '600');
  ['moon', 'tide', 'star'].forEach((suit, i) => {
    const played = S.playedSuits.includes(suit);
    ctx.fillStyle = played ? SUITS[suit].color : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(58 + i * 52, 356, 15, 0, 6.29); ctx.fill();
    text(SUITS[suit].glyph, 58 + i * 52, 357, 16, played ? '#1a1426' : 'rgba(255,255,255,0.55)', 'center');
  });
  // player hand
  const layout = handLayout(p.hand.length);
  layout.forEach((pos, i) => {
    const card = byId[p.hand[i]];
    const affordable = card.cost <= p.energy && S.turn === 'player' && !S.busy;
    const lift = S.hover === i && affordable;
    drawCard(pos.x, pos.y - (lift ? 34 : 0), card, {
      rot: lift ? 0 : pos.rot, lift, affordable,
      playable: affordable, dim: !affordable && S.turn === 'player',
      resonance: affordable && S.playedSuits.includes(card.suit), key: i + 1,
    });
  });
  // End turn button
  const canEnd = S.turn === 'player' && !S.busy && S.screen === 'play';
  ctx.fillStyle = canEnd ? '#c9a24d' : 'rgba(120,110,90,0.6)';
  rr(1064, 556, 178, 62, 16); ctx.fill();
  ctx.strokeStyle = '#ffeec0'; ctx.lineWidth = 2.5; ctx.stroke();
  text(S.busy ? 'Corvane…' : 'End Turn ⏎', 1153, 588, 23, canEnd ? '#2b1c10' : '#e8e0cc', 'center');
  text('keys 1–8 · M mute', 1153, 642, 14, 'rgba(253,246,224,0.75)', 'center', '600');
  drawFx(dt);
  if (S.bannerT > 0) {
    ctx.globalAlpha = Math.min(1, S.bannerT);
    ctx.fillStyle = 'rgba(8,10,28,0.78)'; rr(440, 216, 400, 52, 26); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; ctx.stroke();
    text(S.banner, 640, 243, 24, '#ffeec0', 'center');
    ctx.globalAlpha = 1;
  }
}
function drawFx(dt) {
  for (const pt of S.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const fl of S.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - fl.t / 1.4);
    text(fl.text, fl.x, fl.y - fl.t * 46, 30, fl.color, 'center');
  }
  ctx.globalAlpha = 1;
}

// ---- title / end screens ----------------------------------------------------
function drawTitle(t) {
  drawBackdrop(t);
  ctx.fillStyle = 'rgba(6,8,24,0.45)'; ctx.fillRect(0, 0, W, H);
  text('☾  ≈  ✦', 640, 118, 34, '#ffd97a', 'center');
  ctx.shadowColor = 'rgba(255,190,90,0.65)'; ctx.shadowBlur = 34;
  text('MOONLANTERN DUEL', 640, 190, 76, '#fdf6e0', 'center');
  ctx.shadowBlur = 0;
  text("— The Tidekeeper's Hand —", 640, 248, 30, '#6fe3d4', 'center', 'italic 700');
  wrap('Sera keeps the harbour lanterns lit. Corvane, the Drowned Cartographer, has come to chart them dark. ' +
    'Thirty life each, a deck of Moon, Tide and Star — first lantern out loses.',
    640, 300, 760, 26, 19, '#e8e4d4');
  // how-to panel
  ctx.fillStyle = 'rgba(10,14,38,0.88)'; rr(300, 348, 680, 196, 18); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.5; ctx.stroke();
  const rows = [
    ['☾ Moonlight', 'Grows each round (3 → 8) and refills. Cards cost Moonlight.'],
    ['✦ Resonance', 'Play a 2nd card of the same suit in a turn: +2 power.'],
    ['🛡 🔥 ❄', 'Shield blocks · Burn ticks · Freeze steals Moonlight.'],
    ['🌊 Rising tide', 'Every 4 rounds Corvane hits harder. Finish him before the flood.'],
  ];
  rows.forEach((r, i) => {
    text(r[0], 336, 384 + i * 42, 19, '#ffd97a');
    text(r[1], 512, 384 + i * 42, 17.5, '#e8e4d4', 'left', '600');
  });
  // sample cards fanned at the sides
  drawCard(168, 520, byId.fullmoon, { rot: -0.14, scale: 0.92, affordable: true });
  drawCard(1130, 520, byId.maelstrom, { rot: 0.14, scale: 0.92, affordable: true });
  const pulse = 1 + Math.sin(t * 3) * 0.03;
  ctx.save(); ctx.translate(640, 612); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#c9a24d'; rr(-170, -32, 340, 64, 18); ctx.fill();
  ctx.strokeStyle = '#ffeec0'; ctx.lineWidth = 3; ctx.stroke();
  text('▶  Light the lanterns', 0, 2, 27, '#2b1c10', 'center');
  ctx.restore();
  text('click or press Enter · keys 1–8 play cards · Space ends turn · M mute', 640, 678, 16, 'rgba(253,246,224,0.8)', 'center', '600');
}
function drawEnd(t, won) {
  drawBackdrop(t);
  ctx.fillStyle = won ? 'rgba(20,16,4,0.5)' : 'rgba(6,8,24,0.62)'; ctx.fillRect(0, 0, W, H);
  drawPortrait(640, 210, 84, won ? 'player' : 'foe', t);
  ctx.shadowColor = won ? 'rgba(255,190,90,0.7)' : 'rgba(120,90,200,0.7)'; ctx.shadowBlur = 30;
  text(won ? '🏮 THE LANTERNS HOLD' : '🌑 THE CHART GOES DARK', 640, 356, 54, won ? '#ffeec0' : '#c9a7ff', 'center');
  ctx.shadowBlur = 0;
  wrap(won ? 'Corvane folds his drowned charts and slips back under the harbour. Sera trims every wick — the fleet sails home by moonlight.'
           : 'One by one the lanterns gutter out, and Corvane inks the harbour into his atlas of dark water. The tide will bring another chance.',
    640, 412, 720, 27, 19, '#e8e4d4');
  const st = S.stats;
  const stats = [['Rounds', S.round], ['Damage dealt', st.dealt], ['Damage taken', st.taken],
    ['Cards played', st.cards], ['Resonances', st.combos], ['Life left', Math.max(0, S.player.life)]];
  stats.forEach((s, i) => {
    const x = 640 + (i - 2.5) * 168;
    ctx.fillStyle = 'rgba(10,14,38,0.85)'; rr(x - 76, 462, 152, 84, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,77,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    text(String(s[1]), x, 492, 34, '#ffd97a', 'center');
    text(s[0], x, 526, 15, '#cfd8ea', 'center', '600');
  });
  const pulse = 1 + Math.sin(t * 3) * 0.03;
  ctx.save(); ctx.translate(640, 622); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#c9a24d'; rr(-160, -30, 320, 60, 16); ctx.fill();
  ctx.strokeStyle = '#ffeec0'; ctx.lineWidth = 3; ctx.stroke();
  text(won ? '↻  Duel again' : '↻  Relight & retry', 0, 2, 26, '#2b1c10', 'center');
  ctx.restore();
  text('click or press R for a rematch', 640, 682, 16, 'rgba(253,246,224,0.8)', 'center', '600');
  if (S) drawFx(0);
}

// ---- input ------------------------------------------------------------------
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
}
canvas.addEventListener('pointermove', e => {
  if (!S || S.screen !== 'play') return;
  const m = toGame(e);
  S.hover = -1;
  handLayout(S.player.hand.length).forEach((pos, i) => {
    if (Math.abs(m.x - pos.x) < CARD_W / 2 && Math.abs(m.y - pos.y) < CARD_H / 2 + 20) S.hover = i;
  });
});
canvas.addEventListener('pointerdown', e => {
  const m = toGame(e);
  if (!S || S.screen === 'title') { newGame(); sfx('play'); return; }
  if (S.screen === 'win' || S.screen === 'loss') { newGame(); sfx('play'); return; }
  if (S.turn !== 'player' || S.busy) return;
  if (m.x > 1064 && m.x < 1242 && m.y > 556 && m.y < 618) { endTurn(); return; }
  const layout = handLayout(S.player.hand.length);
  for (let i = layout.length - 1; i >= 0; i--) {
    if (Math.abs(m.x - layout[i].x) < CARD_W / 2 && Math.abs(m.y - layout[i].y) < CARD_H / 2 + 24) {
      if (playCard('player', i)) sfx('play');
      else { log('Not enough Moonlight for that card.'); sfx('freeze'); }
      return;
    }
  }
});
window.addEventListener('keydown', e => {
  if (e.key === 'm' || e.key === 'M') { muted = !muted; if (S) log(muted ? 'Sound off.' : 'Sound on.'); return; }
  if (!S || S.screen === 'title') { if (e.key === 'Enter' || e.key === ' ') { newGame(); sfx('play'); } return; }
  if (S.screen === 'win' || S.screen === 'loss') { if (e.key === 'r' || e.key === 'R' || e.key === 'Enter') newGame(); return; }
  if (S.turn !== 'player' || S.busy) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); endTurn(); }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= S.player.hand.length) {
    if (playCard('player', n - 1)) sfx('play'); else log('Not enough Moonlight for that card.');
  }
});

// ---- screenshot scenes (deterministic, real game states) --------------------
function shotScene(name) {
  newGame();
  if (name === 'title') { S.screen = 'title'; return; }
  // a rich mid-duel table: round 4, shields/burn up, resonance armed
  S.round = 4; S.turn = 'player'; S.busy = false; S.bannerT = 0;
  S.player.life = 21; S.player.shield = 6; S.player.energy = 4; S.player.maxEnergy = 6;
  S.player.hand = ['crescent', 'undertow', 'moonwell', 'comet', 'lantern'];
  S.player.deck = S.player.deck.slice(0, 14); S.player.discard = ['riptide', 'spark', 'secondwave'];
  S.foe.life = 17; S.foe.shield = 4; S.foe.burn = 2; S.foe.energy = 0; S.foe.maxEnergy = 6;
  S.foe.hand = ['nova', 'tidalwall', 'eclipse', 'wish'];
  S.foe.deck = S.foe.deck.slice(0, 15); S.foe.discard = ['spark', 'riptide'];
  S.playedSuits = ['moon'];
  S.log = ['Corvane plays Nova Sigil (4 damage, +4 Shield).',
    'Sera plays Lantern Guard (+6 Shield).',
    'Corvane burns for 2. Moon suit armed — Resonance ready!'];
  S.lastPlayed = null; S.hover = 3;
  S.stats = { dealt: 17, taken: 13, cards: 9, combos: 2 };
  if (name === 'win') { S.screen = 'win'; S.foe.life = 0; S.player.life = 12; S.round = 7;
    S.stats = { dealt: 38, taken: 24, cards: 16, combos: 5 }; }
  if (name === 'loss') { S.screen = 'loss'; S.player.life = 0; S.foe.life = 9; S.round = 8;
    S.stats = { dealt: 27, taken: 36, cards: 15, combos: 3 }; }
}

// ---- main loop --------------------------------------------------------------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
}
window.addEventListener('resize', resize); resize();

if (SHOT) shotScene(SHOT);
else { newGame(); S.screen = 'title'; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = SHOT ? 2.4 : now / 1000;
  if (S) {
    if (S.bannerT > 0) S.bannerT -= dt;
    if (S.lastPlayed) S.lastPlayed.t += dt;
    for (const fl of S.floaters) fl.t += dt;
    S.floaters = S.floaters.filter(f => f.t < 1.4);
    for (const pt of S.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt; }
    S.particles = S.particles.filter(p => p.t < p.life);
    if (S.busy && S.screen === 'play' && !SHOT) {
      S.aiTimer -= dt;
      if (S.aiTimer <= 0) aiStep();
    }
  }
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a0e24'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  if (S.shake > 0 && !SHOT) { ctx.translate((rnd() - 0.5) * S.shake, (rnd() - 0.5) * S.shake); S.shake *= 0.85; }
  if (!S || S.screen === 'title') drawTitle(t);
  else if (S.screen === 'win') drawEnd(t, true);
  else if (S.screen === 'loss') drawEnd(t, false);
  else drawTable(t, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
