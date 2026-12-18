// main.js — boot, input wiring, and turn flow: playing cards, targeting
// spells, attacking, the Ashwarden's animated turn, overlays, keyboard
// controls, and the #battle / #win / #loss demo states used for screenshots.

import { FACTIONS, cardById } from './cards-data.js';
import {
  createMatch, beginTurn, payForHandCard, summonCreature, drawCards,
  damageHero, damageCreature, healHero, buffCreature, resolveAttack,
  legalAttackTargets, logLine, makeCreature, checkWinner,
} from './game-state.js';
import { planIntent, chooseAiCardToPlay, chooseAiSpellTarget, chooseAiAttack } from './opponent-ai.js';
import { renderGame, findCreatureNode, findHeroNode, sigilSvg } from './board-render.js';
import { sfx, setMuted, spawnFloatingText, shakeElement, lungeElement, burstSparks, emberConfetti } from './effects-audio.js';

let state = null;
const ui = {
  selectedHand: -1, selectedAttacker: null,
  targetingSpell: null, targetingKind: null,
  message: '', muted: false, busy: false,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function render() {
  renderGame(state, ui, handlers);
}

function say(message) {
  ui.message = message;
}

function clearSelection() {
  ui.selectedHand = -1;
  ui.selectedAttacker = null;
  ui.targetingSpell = null;
  ui.targetingKind = null;
}

// ---------- playing cards ----------

function needsTarget(card) {
  return card.type === 'spell' && (card.effect === 'burn' || card.effect === 'grow');
}

function onHandCard(index) {
  if (state.phase !== 'player' || ui.busy) return;
  const held = state.player.hand[index];
  if (!held) return;
  const card = cardById(held.cardId);
  if (card.cost > state.player.energy) {
    say(`Not enough energy for ${card.name} (costs ${card.cost}, you have ${state.player.energy}).`);
    sfx.error(); render(); return;
  }
  if (card.type === 'creature' && state.player.board.length >= 5) {
    say('Your board is full (5 creatures). Attack or end the turn.');
    sfx.error(); render(); return;
  }
  if (needsTarget(card)) {
    if (card.effect === 'grow' && state.player.board.length === 0) {
      say('Wild Growth needs a friendly creature on the board.');
      sfx.error(); render(); return;
    }
    ui.selectedHand = index;
    ui.targetingSpell = index;
    ui.targetingKind = card.effect;
    ui.selectedAttacker = null;
    say(card.effect === 'burn'
      ? `${card.name}: click an enemy creature or the Ashwarden to deal ${card.amount}.`
      : `${card.name}: click a friendly creature to give it +${card.amount}/+${card.amount}.`);
    sfx.click(); render(); return;
  }
  playCardFromHand('player', index, null);
}

function playCardFromHand(who, index, target) {
  const paid = payForHandCard(state, who, index);
  if (!paid) return false;
  const { card, kindled } = paid;
  if (card.type === 'creature') {
    const creature = summonCreature(state, who, card, kindled);
    render();
    const node = findCreatureNode(creature.uid);
    if (kindled) { burstSparks(node, FACTIONS[card.faction].color); sfx.kindle(); }
    else sfx.playCard();
    if (who === 'player') {
      say(kindled
        ? `${card.name} lands KINDLED at ${creature.atk}/${creature.hp}!`
        : `${card.name} joins your board${card.keyword === 'Rush' ? ' — it can attack now!' : '.'}`);
    }
  } else {
    resolveSpell(who, card, kindled, target);
    logLine(state, `${state[who].name} casts ${card.name}${kindled ? ' — KINDLED, draws a card!' : ''}`);
    if (kindled) { drawCards(state, who, 1); sfx.kindle(); }
  }
  clearSelection();
  render();
  maybeFinish();
  return true;
}

function resolveSpell(who, card, kindled, target) {
  const foe = who === 'player' ? 'enemy' : 'player';
  if (card.effect === 'burn' && target) {
    if (target.kind === 'hero') {
      damageHero(state, target.owner, card.amount, who);
      render();
      const node = findHeroNode(target.owner);
      shakeElement(node); spawnFloatingText(node, `-${card.amount}`, 'dmg');
    } else {
      const died = damageCreature(state, target.owner, target.uid, card.amount, who);
      render();
      const node = findCreatureNode(target.uid);
      shakeElement(node); spawnFloatingText(node, `-${card.amount}`, 'dmg');
      if (died) burstSparks(node, FACTIONS[card.faction].color);
    }
    sfx.hit();
    if (who === 'player') say(`${card.name} hits for ${card.amount}.`);
  } else if (card.effect === 'storm') {
    const victims = [...state[foe].board];
    victims.forEach((c) => damageCreature(state, foe, c.uid, card.amount, who));
    render();
    victims.forEach((c) => {
      const node = findCreatureNode(c.uid);
      shakeElement(node); spawnFloatingText(node, `-${card.amount}`, 'dmg');
    });
    sfx.attack();
    if (who === 'player') say(`Ember Storm scorches every enemy creature for ${card.amount}.`);
  } else if (card.effect === 'heal') {
    healHero(state, who, card.amount);
    render();
    spawnFloatingText(findHeroNode(who), `+${card.amount}`, 'heal');
    sfx.heal();
    if (who === 'player') say(`Healing Rain restores ${card.amount} life.`);
  } else if (card.effect === 'draw') {
    drawCards(state, who, card.amount);
    sfx.draw();
    if (who === 'player') say(`Tidal Insight draws ${card.amount} cards.`);
  } else if (card.effect === 'grow' && target) {
    buffCreature(state, target.owner, target.uid, card.amount);
    render();
    const node = findCreatureNode(target.uid);
    burstSparks(node, FACTIONS.grove.color);
    spawnFloatingText(node, `+${card.amount}/+${card.amount}`, 'heal');
    sfx.heal();
    if (who === 'player') say(`Wild Growth surges — +${card.amount}/+${card.amount}!`);
  }
}

// ---------- attacking ----------

function onCreature(owner, uid, node) {
  if (state.phase !== 'player' || ui.busy) return;
  if (ui.targetingSpell !== null) {
    const card = cardById(state.player.hand[ui.targetingSpell].cardId);
    if (card.effect === 'burn' && owner === 'enemy') {
      playCardFromHand('player', ui.targetingSpell, { kind: 'creature', uid, owner });
    } else if (card.effect === 'grow' && owner === 'player') {
      playCardFromHand('player', ui.targetingSpell, { kind: 'creature', uid, owner });
    } else {
      say('That is not a legal target for this spell. Esc to cancel.');
      sfx.error(); render();
    }
    return;
  }
  if (owner === 'player') {
    const creature = state.player.board.find((c) => c.uid === uid);
    if (!creature.ready) {
      say(`${creature.name} is resting — it attacks next turn (Rush creatures attack at once).`);
      sfx.error(); render(); return;
    }
    ui.selectedAttacker = ui.selectedAttacker === uid ? null : uid;
    ui.selectedHand = -1;
    say(ui.selectedAttacker
      ? `${creature.name} ready: click an enemy creature${legalAttackTargets(state, 'player').face ? ' or the Ashwarden' : ' (Guard blocks the face!)'}.`
      : 'Attack cancelled.');
    sfx.click(); render(); return;
  }
  if (ui.selectedAttacker) {
    const legal = legalAttackTargets(state, 'player');
    if (!legal.creatures.some((c) => c.uid === uid)) {
      say('A Guard creature blocks the way — attack the Guard first!');
      sfx.error(); shakeElement(node); render(); return;
    }
    performAttack('player', ui.selectedAttacker, { kind: 'creature', uid });
  }
}

function onHero(who, node) {
  if (state.phase !== 'player' || ui.busy || who !== 'enemy') return;
  if (ui.targetingSpell !== null && ui.targetingKind === 'burn') {
    playCardFromHand('player', ui.targetingSpell, { kind: 'hero', owner: 'enemy' });
    return;
  }
  if (ui.selectedAttacker) {
    if (!legalAttackTargets(state, 'player').face) {
      say('A Guard creature blocks the way — attack the Guard first!');
      sfx.error(); shakeElement(node); render(); return;
    }
    performAttack('player', ui.selectedAttacker, { kind: 'hero' });
  }
}

async function performAttack(side, attackerUid, target) {
  const attackerNode = findCreatureNode(attackerUid);
  lungeElement(attackerNode, side === 'player');
  sfx.attack();
  await sleep(190);
  const result = resolveAttack(state, side, attackerUid, target);
  clearSelection();
  render();
  if (result) {
    const targetNode = target.kind === 'hero'
      ? findHeroNode(side === 'player' ? 'enemy' : 'player')
      : findCreatureNode(target.uid);
    shakeElement(targetNode);
    spawnFloatingText(targetNode, `-${result.damage}`, 'dmg');
    if (result.counter > 0) spawnFloatingText(findCreatureNode(attackerUid), `-${result.counter}`, 'dmg small');
    sfx.hit();
    if (side === 'player') {
      say(target.kind === 'hero'
        ? `${result.attackerName} hits the Ashwarden for ${result.damage}!`
        : `${result.attackerName} clashes${result.killed ? ' and slays its foe' : ''}${result.died ? ' but falls too' : ''}.`);
      render();
    }
  }
  maybeFinish();
}

// ---------- turn flow ----------

async function endPlayerTurn() {
  if (state.phase !== 'player' || ui.busy) return;
  clearSelection();
  ui.busy = true;
  state.phase = 'enemy';
  say('The Ashwarden moves…');
  render();
  await sleep(650);
  beginTurn(state, 'enemy');
  render();
  await sleep(450);

  // Play cards one at a time so each landing is readable.
  for (let guard = 0; guard < 8 && !state.winner; guard++) {
    const index = chooseAiCardToPlay(state);
    if (index < 0) break;
    const card = cardById(state.enemy.hand[index].cardId);
    const target = needsTarget(card) ? chooseAiSpellTarget(state, card) : null;
    if (needsTarget(card) && !target) break;
    say(`Ashwarden plays ${card.name}.`);
    playCardFromHand('enemy', index, target);
    render();
    await sleep(820);
  }
  // Then attack one creature at a time.
  for (let guard = 0; guard < 8 && !state.winner; guard++) {
    const choice = chooseAiAttack(state);
    if (!choice) break;
    await performAttack('enemy', choice.attackerUid, choice.target);
    render();
    await sleep(620);
  }
  if (state.winner) { ui.busy = false; maybeFinish(); return; }

  state.turn += 1;
  state.phase = 'player';
  beginTurn(state, 'player');
  state.intent = planIntent(state);
  ui.busy = false;
  say(`Turn ${state.turn}. You draw — energy ${state.player.energy}/${state.player.maxEnergy}. Mind the intent!`);
  sfx.deal();
  render();
}

function maybeFinish() {
  checkWinner(state);
  if (!state.winner) return;
  ui.busy = false;
  render();
  showEndOverlay(state.winner === 'player');
}

function showEndOverlay(won) {
  const overlay = document.getElementById('end-overlay');
  overlay.className = `overlay end-overlay ${won ? 'won' : 'lost'}`;
  document.getElementById('end-title').textContent = won ? 'VICTORY!' : 'DEFEAT';
  document.getElementById('end-subtitle').textContent = won
    ? 'The Ashwarden crumbles into cinders. The table is yours.'
    : 'Your last ember gutters out. The Ashwarden keeps the table… this time.';
  document.getElementById('end-stats').innerHTML = `
    <div><span>${state.turn}</span><label>turns</label></div>
    <div><span>${state.stats.damageDealt}</span><label>damage dealt</label></div>
    <div><span>${state.stats.creaturesSlain}</span><label>creatures slain</label></div>
    <div><span>${Math.max(0, state.player.life)} ♥</span><label>your life left</label></div>`;
  document.getElementById('rematch-btn').textContent = won ? 'REMATCH ▸' : 'TRY AGAIN ▸';
  overlay.classList.remove('hidden');
  if (won) { emberConfetti(); sfx.win(); } else sfx.lose();
}

function startMatch(seed = Math.floor(Math.random() * 1e9)) {
  state = createMatch(seed);
  state.intent = planIntent(state);
  clearSelection();
  ui.busy = false;
  say('Your move: click a glowing card to play it. Play a 2nd Ember/Tide/Grove card to Kindle it!');
  document.getElementById('title-overlay').classList.add('hidden');
  document.getElementById('end-overlay').classList.add('hidden');
  render();
}

// ---------- demo states for screenshots (real game state, real rendering) ----------

function placeDemoCreature(who, cardId, ready, kindled = false, hpOverride = null) {
  const creature = makeCreature(state, cardById(cardId), kindled);
  creature.ready = ready;
  if (hpOverride !== null) creature.hp = hpOverride;
  state[who].board.push(creature);
  return creature;
}

function setDemoHand(who, cardIds) {
  state[who].hand = cardIds.map((cardId) => ({ uid: state.nextUid++, cardId }));
}

function setupBattleDemo() {
  state = createMatch(20261218);
  state.turn = 6;
  state.phase = 'player';
  state.player.life = 24;
  state.enemy.life = 17;
  state.player.maxEnergy = 6; state.player.energy = 5;
  state.enemy.maxEnergy = 6; state.enemy.energy = 0;
  state.player.board = []; state.enemy.board = [];
  placeDemoCreature('enemy', 'wave-knight', true);
  placeDemoCreature('enemy', 'ash-hound', true, false, 1);
  placeDemoCreature('enemy', 'thorn-stag', false);
  placeDemoCreature('enemy', 'sprout-guardian', true);
  placeDemoCreature('player', 'magma-brute', true);
  placeDemoCreature('player', 'sprout-guardian', true);
  placeDemoCreature('player', 'reef-caller', true, true);
  placeDemoCreature('player', 'mist-sprite', true);
  setDemoHand('player', ['cinder-imp', 'spark-lash', 'healing-rain', 'pyrewing-drake', 'tidal-insight']);
  setDemoHand('enemy', ['ember-storm', 'elder-treant', 'frost-snap', 'mist-sprite']);
  state.player.playedFactions = ['ember'];
  state.stats = { damageDealt: 13, cardsPlayed: 7, creaturesSlain: 3 };
  state.intent = planIntent(state);
  logLine(state, 'Magma Brute clashes with Wave Knight.');
  logLine(state, 'Spark Lash scorches Ash Hound to 1 health.');
  clearSelection(); ui.busy = false;
  say('Your move — Ember is primed: play Cinder Imp or Spark Lash to KINDLE it!');
  document.getElementById('title-overlay').classList.add('hidden');
  document.getElementById('end-overlay').classList.add('hidden');
  render();
}

function setupEndDemo(won) {
  setupBattleDemo();
  state.turn = 9;
  state.player.life = won ? 14 : 0;
  state.enemy.life = won ? 0 : 11;
  state.stats = { damageDealt: won ? 30 : 19, cardsPlayed: 12, creaturesSlain: won ? 6 : 4 };
  state.winner = won ? 'player' : 'enemy';
  state.phase = 'over';
  render();
  showEndOverlay(won);
}

// ---------- input wiring ----------

const handlers = { onHandCard, onCreature, onHero };

function bindControls() {
  document.getElementById('end-turn-btn').addEventListener('click', endPlayerTurn);
  document.getElementById('mute-btn').addEventListener('click', () => {
    ui.muted = setMuted(!ui.muted);
    render();
  });
  document.getElementById('play-btn').addEventListener('click', () => { sfx.deal(); startMatch(); });
  document.getElementById('rematch-btn').addEventListener('click', () => { sfx.deal(); startMatch(); });
  document.getElementById('howto-btn').addEventListener('click', () => {
    document.getElementById('howto-panel').classList.toggle('hidden');
  });
  document.addEventListener('keydown', (event) => {
    if (!document.getElementById('title-overlay').classList.contains('hidden')) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); startMatch(); }
      return;
    }
    if (event.key >= '1' && event.key <= '7') onHandCard(Number(event.key) - 1);
    else if (event.key === ' ') { event.preventDefault(); endPlayerTurn(); }
    else if (event.key === 'Escape') { clearSelection(); say('Selection cancelled.'); render(); }
    else if (event.key === 'm' || event.key === 'M') { ui.muted = setMuted(!ui.muted); render(); }
    else if (event.key === 'Enter') {
      if (ui.selectedAttacker && legalAttackTargets(state, 'player').face) {
        performAttack('player', ui.selectedAttacker, { kind: 'hero' });
      } else if (ui.targetingSpell !== null && ui.targetingKind === 'burn') {
        playCardFromHand('player', ui.targetingSpell, { kind: 'hero', owner: 'enemy' });
      }
    }
  });
}

function paintTitleFactions() {
  const row = document.getElementById('title-factions');
  row.innerHTML = Object.values(FACTIONS).map((faction) => `
    <div class="title-faction" style="--fc:${faction.color};--fb:${faction.bright};--fd:${faction.dark}">
      ${sigilSvg(faction.id, 54)}
      <strong>${faction.name.toUpperCase()}</strong>
      <span>${faction.style}</span>
    </div>`).join('');
}

function bootGame() {
  paintTitleFactions();
  bindControls();
  const hash = window.location.hash;
  if (hash === '#battle') setupBattleDemo();
  else if (hash === '#win') setupEndDemo(true);
  else if (hash === '#loss') setupEndDemo(false);
  else {
    // Title screen over a live, freshly dealt table behind it.
    state = createMatch(4242);
    state.intent = planIntent(state);
    say('Welcome to Emberfall Duels.');
    render();
  }
  // Exposed for automated smoke tests; not used by the game itself.
  window.__emberfall = { getState: () => state, startMatch, endPlayerTurn, onHandCard };
}

bootGame();
