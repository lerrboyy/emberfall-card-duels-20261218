// game-state.js — match state and the pure rules: drawing, Kindling combos,
// playing cards, combat maths, fatigue, and win detection. No DOM here.

import { buildDeckList, cardById } from './cards-data.js';

export const STARTING_LIFE = 30;
export const BOARD_LIMIT = 5;
export const HAND_LIMIT = 7;

function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function freshSide(name, deck) {
  return {
    name, life: STARTING_LIFE, deck, hand: [], board: [],
    energy: 0, maxEnergy: 0, fatigue: 0, playedFactions: [],
  };
}

export function createMatch(seed = 1) {
  const random = seededRandom(seed);
  const state = {
    turn: 1, phase: 'player', winner: null, nextUid: 1,
    player: freshSide('You', shuffled(buildDeckList(), random)),
    enemy: freshSide('The Ashwarden', shuffled(buildDeckList(), random)),
    intent: null, log: [],
    stats: { damageDealt: 0, cardsPlayed: 0, creaturesSlain: 0 },
  };
  drawCards(state, 'player', 4);
  drawCards(state, 'enemy', 5); // second player compensation
  beginTurn(state, 'player');
  logLine(state, 'The duel begins. First to zero life falls.');
  return state;
}

export function otherSide(who) {
  return who === 'player' ? 'enemy' : 'player';
}

export function logLine(state, text) {
  state.log.unshift(text);
  if (state.log.length > 6) state.log.length = 6;
}

export function drawCards(state, who, count) {
  const side = state[who];
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (side.deck.length === 0) {
      side.fatigue += 1;
      side.life -= side.fatigue;
      logLine(state, `${side.name} is out of cards — fatigue for ${side.fatigue}!`);
      continue;
    }
    const cardId = side.deck.pop();
    if (side.hand.length < HAND_LIMIT) {
      const held = { uid: state.nextUid++, cardId };
      side.hand.push(held);
      drawn.push(held);
    } else {
      logLine(state, `${side.name}'s hand is full — ${cardById(cardId).name} burns away.`);
    }
  }
  checkWinner(state);
  return drawn;
}

// Start-of-turn bookkeeping: energy grows by one each round (cap 10),
// creatures wake up, the Kindling tracker resets, then draw.
export function beginTurn(state, who, draw = true) {
  const side = state[who];
  side.maxEnergy = Math.min(10, state.turn);
  side.energy = side.maxEnergy;
  side.playedFactions = [];
  for (const creature of side.board) creature.ready = true;
  if (draw && state.turn > 1) drawCards(state, who, 1);
  else if (draw && who === 'enemy') drawCards(state, who, 1);
}

export function isKindled(state, who, card) {
  return state[who].playedFactions.includes(card.faction);
}

export function makeCreature(state, card, kindled) {
  const bonus = kindled ? 1 : 0;
  return {
    uid: state.nextUid++, cardId: card.id, name: card.name, faction: card.faction,
    atk: card.atk + bonus, hp: card.hp + bonus, maxHp: card.hp + bonus,
    keyword: card.keyword || null,
    ready: card.keyword === 'Rush',
    kindled: !!kindled,
  };
}

// Pay for and remove a hand card; returns { card, kindled } or null if illegal.
export function payForHandCard(state, who, handIndex) {
  const side = state[who];
  const held = side.hand[handIndex];
  if (!held) return null;
  const card = cardById(held.cardId);
  if (card.cost > side.energy) return null;
  if (card.type === 'creature' && side.board.length >= BOARD_LIMIT) return null;
  const kindled = isKindled(state, who, card);
  side.energy -= card.cost;
  side.hand.splice(handIndex, 1);
  if (!side.playedFactions.includes(card.faction)) side.playedFactions.push(card.faction);
  if (who === 'player') state.stats.cardsPlayed += 1;
  return { card, kindled };
}

export function summonCreature(state, who, card, kindled) {
  const creature = makeCreature(state, card, kindled);
  state[who].board.push(creature);
  if (card.onPlay === 'draw') drawCards(state, who, 1);
  if (card.onPlay === 'heal') healHero(state, who, 3);
  logLine(state, `${state[who].name} plays ${card.name}${kindled ? ' — KINDLED +1/+1!' : ''}`);
  return creature;
}

export function damageHero(state, who, amount, source) {
  state[who].life -= amount;
  if (source === 'player') state.stats.damageDealt += amount;
  checkWinner(state);
}

export function healHero(state, who, amount) {
  state[who].life = Math.min(STARTING_LIFE, state[who].life + amount);
}

// Returns true when the creature died.
export function damageCreature(state, owner, uid, amount, source) {
  const board = state[owner].board;
  const creature = board.find((c) => c.uid === uid);
  if (!creature) return false;
  creature.hp -= amount;
  if (creature.hp <= 0) {
    state[owner].board = board.filter((c) => c.uid !== uid);
    if (source === 'player') state.stats.creaturesSlain += 1;
    logLine(state, `${creature.name} falls.`);
    return true;
  }
  return false;
}

export function buffCreature(state, owner, uid, amount) {
  const creature = state[owner].board.find((c) => c.uid === uid);
  if (!creature) return;
  creature.atk += amount;
  creature.hp += amount;
  creature.maxHp += amount;
}

// Guard rule: while a Guard creature stands, attackers may only hit Guards.
export function legalAttackTargets(state, attackerSide) {
  const defenders = state[otherSide(attackerSide)].board;
  const guards = defenders.filter((c) => c.keyword === 'Guard');
  if (guards.length > 0) return { creatures: guards, face: false };
  return { creatures: defenders, face: true };
}

// target: { kind: 'hero' } or { kind: 'creature', uid }
export function resolveAttack(state, attackerSide, attackerUid, target) {
  const defenderSide = otherSide(attackerSide);
  const attacker = state[attackerSide].board.find((c) => c.uid === attackerUid);
  if (!attacker || !attacker.ready) return null;
  attacker.ready = false;
  const result = { attackerName: attacker.name, damage: attacker.atk, counter: 0, killed: false, died: false };
  if (target.kind === 'hero') {
    damageHero(state, defenderSide, attacker.atk, attackerSide);
    logLine(state, `${attacker.name} strikes ${state[defenderSide].name} for ${attacker.atk}!`);
  } else {
    const defender = state[defenderSide].board.find((c) => c.uid === target.uid);
    if (!defender) return null;
    result.counter = defender.atk;
    result.killed = damageCreature(state, defenderSide, defender.uid, attacker.atk, attackerSide);
    result.died = damageCreature(state, attackerSide, attacker.uid, defender.atk, defenderSide);
    logLine(state, `${attacker.name} clashes with ${defender.name}.`);
  }
  checkWinner(state);
  return result;
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  if (state.enemy.life <= 0 && state.player.life > 0) state.winner = 'player';
  else if (state.player.life <= 0 && state.enemy.life > 0) state.winner = 'enemy';
  else if (state.player.life <= 0 && state.enemy.life <= 0) state.winner = 'enemy';
  if (state.winner) state.phase = 'over';
  return state.winner;
}
