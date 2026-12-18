// board-render.js — builds the whole table DOM from state: hero panels,
// opponent card-backs, both board rows, the player's fanned hand, the intent
// banner, Kindling combo chips, energy crystals, and the duel log.

import { FACTIONS, cardById } from './cards-data.js';
import { isKindled, legalAttackTargets, BOARD_LIMIT } from './game-state.js';

// Sigil shapes: flame (Ember), wave (Tide), leaf (Grove) as inline SVG paths.
const SIGIL_PATHS = {
  flame: '<path d="M50 4 C58 22 78 34 78 58 A28 28 0 1 1 22 58 C22 40 34 30 39 16 C44 26 49 30 49 30 C46 20 46 10 50 4 Z"/>',
  wave: '<path d="M6 34 Q24 16 42 34 T78 34 T114 34" fill="none" stroke-width="11" stroke-linecap="round" transform="scale(0.86)"/><path d="M6 62 Q24 44 42 62 T78 62 T114 62" fill="none" stroke-width="11" stroke-linecap="round" transform="scale(0.86)"/>',
  leaf: '<path d="M86 12 C46 12 16 42 13 88 C59 85 86 54 86 12 Z"/><path d="M20 82 C36 58 56 36 80 20" fill="none" stroke="#0b2413" stroke-width="5" stroke-linecap="round"/>',
};

export function sigilSvg(factionId, size = 30) {
  const faction = FACTIONS[factionId];
  return `<svg class="sigil" width="${size}" height="${size}" viewBox="0 0 100 100" fill="${faction.bright}" stroke="${faction.bright}" aria-hidden="true">${SIGIL_PATHS[faction.sigil]}</svg>`;
}

function el(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// One full hand card: cost gem, name, faction art, rules text, atk/hp badges.
export function handCardElement(state, held, index, ui) {
  const card = cardById(held.cardId);
  const faction = FACTIONS[card.faction];
  const affordable = card.cost <= state.player.energy && state.phase === 'player' && !ui.busy;
  const kindleReady = isKindled(state, 'player', card);
  const stats = card.type === 'creature'
    ? `<span class="badge atk" title="Attack">${card.atk}</span><span class="badge hp" title="Health">${card.hp}</span>`
    : `<span class="spell-tag">${card.effect.toUpperCase()} ${card.amount}</span>`;
  const node = el(`
    <button type="button" class="hand-card faction-${card.faction} ${affordable ? 'affordable' : 'unaffordable'} ${ui.selectedHand === index ? 'selected' : ''}"
      style="--fc:${faction.color};--fb:${faction.bright};--fd:${faction.dark};--fdeep:${faction.deep};--tilt:${(index - (state.player.hand.length - 1) / 2) * 2.2}deg;--deal-delay:${index * 70}ms"
      aria-label="${escapeHtml(card.name)}, cost ${card.cost}">
      <span class="cost-gem">${card.cost}</span>
      <span class="card-name">${escapeHtml(card.name)}</span>
      <span class="card-art">${sigilSvg(card.faction, 52)}<span class="art-ring"></span></span>
      <span class="card-faction">${faction.name}${card.keyword ? ` • ${card.keyword}` : ''}</span>
      <span class="card-text">${escapeHtml(card.text)}</span>
      ${kindleReady ? `<span class="kindle-badge">KINDLE ${card.type === 'creature' ? '+1/+1' : '+DRAW'}</span>` : ''}
      <span class="card-stats">${stats}</span>
      <span class="key-hint">${index + 1}</span>
    </button>`);
  return node;
}

// A creature standing on the board row, smaller but with huge numerals.
export function boardCreatureElement(creature, owner, ui, state) {
  const faction = FACTIONS[creature.faction];
  const card = cardById(creature.cardId);
  const legal = state.phase === 'player' && ui.selectedAttacker
    ? legalAttackTargets(state, 'player').creatures.some((c) => c.uid === creature.uid)
    : false;
  const spellTarget = ui.targetingSpell !== null && owner === 'enemy';
  const growTarget = ui.targetingSpell !== null && ui.targetingKind === 'grow' && owner === 'player';
  const classes = [
    'board-creature', `faction-${creature.faction}`,
    creature.ready && owner === 'player' && state.phase === 'player' ? 'ready' : '',
    !creature.ready ? 'sleeping' : '',
    ui.selectedAttacker === creature.uid ? 'selected' : '',
    legal || spellTarget || growTarget ? 'targetable' : '',
    creature.hp < creature.maxHp ? 'wounded' : '',
  ].join(' ');
  const node = el(`
    <button type="button" class="${classes}" data-uid="${creature.uid}" data-owner="${owner}"
      style="--fc:${faction.color};--fb:${faction.bright};--fd:${faction.dark};--fdeep:${faction.deep}"
      aria-label="${escapeHtml(creature.name)} ${creature.atk} attack ${creature.hp} health">
      <span class="creature-name">${escapeHtml(creature.name)}</span>
      <span class="creature-art">${sigilSvg(creature.faction, 46)}</span>
      ${creature.keyword ? `<span class="keyword-ribbon">${creature.keyword.toUpperCase()}</span>` : ''}
      ${creature.kindled ? '<span class="kindled-mark" title="Kindled">✦</span>' : ''}
      ${!creature.ready ? '<span class="sleep-tag">RESTING</span>' : ''}
      <span class="badge atk big">${creature.atk}</span>
      <span class="badge hp big">${creature.hp}</span>
      <span class="creature-cost">${card.cost}</span>
    </button>`);
  return node;
}

function emptySlotElement() {
  return el('<div class="empty-slot" aria-hidden="true"></div>');
}

export function heroPanelElement(state, who, ui) {
  const side = state[who];
  const isEnemy = who === 'enemy';
  const faceTargetable = isEnemy && state.phase === 'player' && !ui.busy &&
    ((ui.selectedAttacker && legalAttackTargets(state, 'player').face) ||
      (ui.targetingSpell !== null && ui.targetingKind === 'burn'));
  const node = el(`
    <button type="button" class="hero-panel ${isEnemy ? 'enemy-hero' : 'player-hero'} ${faceTargetable ? 'targetable' : ''} ${side.life <= 8 ? 'danger' : ''}"
      data-hero="${who}" aria-label="${escapeHtml(side.name)}, ${side.life} life">
      <span class="hero-portrait">${sigilSvg(isEnemy ? 'ember' : 'grove', 44)}</span>
      <span class="hero-meta">
        <span class="hero-name">${escapeHtml(side.name)}</span>
        <span class="hero-sub">Deck ${side.deck.length} • Hand ${side.hand.length}</span>
      </span>
      <span class="hero-life"><span class="heart">♥</span>${side.life}</span>
    </button>`);
  return node;
}

export function opponentHandElement(state) {
  const wrap = el('<div class="opponent-hand" aria-label="Opponent hand"></div>');
  state.enemy.hand.forEach((held, i) => {
    const back = el(`
      <div class="card-back" style="--tilt:${(i - (state.enemy.hand.length - 1) / 2) * 3}deg">
        ${sigilSvg('ember', 30)}<span class="back-title">EMBERFALL</span>
      </div>`);
    wrap.appendChild(back);
  });
  const label = el(`<div class="opponent-hand-label">Ashwarden's hand × ${state.enemy.hand.length}</div>`);
  wrap.appendChild(label);
  return wrap;
}

export function intentBannerElement(state) {
  if (!state.intent) return el('<div class="intent-bar hidden"></div>');
  return el(`
    <div class="intent-bar">
      <span class="intent-label">⚠ INTENT</span>
      <span class="intent-text">${escapeHtml(state.intent.text.replace(/^Intent: /, ''))}</span>
      <span class="intent-hint">counter: Guard / removal / heal / race</span>
    </div>`);
}

export function comboChipsElement(state) {
  const wrap = el('<div class="combo-bar"><span class="combo-title">KINDLING</span></div>');
  for (const faction of Object.values(FACTIONS)) {
    const lit = state.player.playedFactions.includes(faction.id);
    wrap.appendChild(el(`
      <span class="combo-chip ${lit ? 'lit' : ''}" style="--fc:${faction.color};--fb:${faction.bright}">
        ${sigilSvg(faction.id, 16)} ${faction.name}${lit ? ' — next is KINDLED' : ''}
      </span>`));
  }
  wrap.appendChild(el('<span class="combo-note">2nd same-faction card: creature +1/+1, spell draws</span>'));
  return wrap;
}

export function energyElement(state) {
  const side = state.player;
  let pips = '';
  for (let i = 0; i < 10; i++) {
    pips += `<span class="crystal ${i < side.energy ? 'full' : i < side.maxEnergy ? 'spent' : 'locked'}"></span>`;
  }
  return el(`<div class="energy-box"><span class="energy-label">ENERGY</span><span class="crystals">${pips}</span><span class="energy-num">${side.energy}/${side.maxEnergy}</span></div>`);
}

// Full table re-render. Handlers: onHandCard, onCreature, onHero, onEndTurn, onMute.
export function renderGame(state, ui, handlers) {
  const byId = (id) => document.getElementById(id);

  byId('enemy-hero-slot').replaceChildren(heroPanelElement(state, 'enemy', ui));
  byId('player-hero-slot').replaceChildren(heroPanelElement(state, 'player', ui));
  byId('opponent-hand-slot').replaceChildren(opponentHandElement(state));
  byId('intent-slot').replaceChildren(intentBannerElement(state));
  byId('combo-slot').replaceChildren(comboChipsElement(state));
  byId('energy-slot').replaceChildren(energyElement(state));

  const enemyBoard = byId('enemy-board');
  enemyBoard.replaceChildren();
  state.enemy.board.forEach((c) => enemyBoard.appendChild(boardCreatureElement(c, 'enemy', ui, state)));
  for (let i = state.enemy.board.length; i < BOARD_LIMIT; i++) enemyBoard.appendChild(emptySlotElement());

  const playerBoard = byId('player-board');
  playerBoard.replaceChildren();
  state.player.board.forEach((c) => playerBoard.appendChild(boardCreatureElement(c, 'player', ui, state)));
  for (let i = state.player.board.length; i < BOARD_LIMIT; i++) playerBoard.appendChild(emptySlotElement());

  const hand = byId('player-hand');
  hand.replaceChildren();
  state.player.hand.forEach((held, index) => {
    const node = handCardElement(state, held, index, ui);
    node.addEventListener('click', () => handlers.onHandCard(index));
    hand.appendChild(node);
  });
  if (state.player.hand.length === 0) {
    hand.appendChild(el('<div class="empty-hand">Hand empty — end your turn to draw.</div>'));
  }

  byId('message-bar').textContent = ui.message;
  byId('turn-label').textContent =
    state.phase === 'over' ? 'Duel over'
      : state.phase === 'enemy' ? `Turn ${state.turn} — Ashwarden's move…`
        : `Turn ${state.turn} — your move`;
  byId('log-box').innerHTML = state.log.slice(0, 4)
    .map((line) => `<div class="log-line">${escapeHtml(line)}</div>`).join('');

  const endBtn = byId('end-turn-btn');
  endBtn.disabled = state.phase !== 'player' || ui.busy;
  endBtn.textContent = state.phase === 'enemy' ? 'ASHWARDEN…' : 'END TURN ▸';
  byId('mute-btn').textContent = ui.muted ? '🔇 Sound off' : '🔊 Sound on';

  document.querySelectorAll('.board-creature').forEach((node) => {
    node.addEventListener('click', () => handlers.onCreature(node.dataset.owner, Number(node.dataset.uid), node));
  });
  document.querySelectorAll('.hero-panel').forEach((node) => {
    node.addEventListener('click', () => handlers.onHero(node.dataset.hero, node));
  });
}

export function findCreatureNode(uid) {
  return document.querySelector(`.board-creature[data-uid="${uid}"]`);
}

export function findHeroNode(who) {
  return document.querySelector(`.hero-panel[data-hero="${who}"]`);
}
