// opponent-ai.js — the Ashwarden's brain: a telegraphed intent the player can
// read and counter, plus the choices it makes when its turn actually runs.

import { cardById } from './cards-data.js';
import { isKindled, legalAttackTargets, BOARD_LIMIT } from './game-state.js';

// What the Ashwarden plans to do next, shown to the player during their turn.
// It plans with the energy it will have: this round's crystal count.
export function planIntent(state) {
  const enemy = state.enemy;
  const energy = Math.min(10, state.turn);
  const affordable = enemy.hand
    .map((held) => cardById(held.cardId))
    .filter((card) => card.cost <= energy)
    .filter((card) => card.type !== 'creature' || enemy.board.length < BOARD_LIMIT)
    .sort((a, b) => b.cost - a.cost);
  const plays = affordable[0] ? `plays ${affordable[0].name}` : 'holds its cards';

  let strikes = 'no attack ready';
  const readyNext = [...enemy.board].sort((a, b) => b.atk - a.atk)[0];
  if (readyNext) {
    const guards = state.player.board.filter((c) => c.keyword === 'Guard');
    strikes = guards.length > 0
      ? `${readyNext.name} → your Guard`
      : `${readyNext.name} → your face for ${readyNext.atk}`;
  }
  return { plays, strikes, text: `Intent: ${plays} • ${strikes}` };
}

// Pick the next card the Ashwarden plays, or -1 to stop playing cards.
// Prefers spending the full curve, Kindling a second same-faction card,
// and only fires situational spells when they actually do something.
export function chooseAiCardToPlay(state) {
  const enemy = state.enemy;
  let best = -1;
  let bestScore = -Infinity;
  enemy.hand.forEach((held, index) => {
    const card = cardById(held.cardId);
    if (card.cost > enemy.energy) return;
    if (card.type === 'creature' && enemy.board.length >= BOARD_LIMIT) return;
    let score = card.cost * 2;
    if (isKindled(state, 'enemy', card)) score += 3;
    if (card.type === 'creature') score += card.atk + card.hp * 0.6;
    if (card.effect === 'heal') score += enemy.life <= 14 ? 6 : -8;
    if (card.effect === 'storm') score += state.player.board.length >= 2 ? 7 : -8;
    if (card.effect === 'draw') score += enemy.hand.length <= 3 ? 5 : 1;
    if (card.effect === 'grow') score += enemy.board.length > 0 ? 4 : -8;
    if (card.effect === 'burn') score += 4;
    if (score > bestScore) { bestScore = score; best = index; }
  });
  return bestScore > 0 ? best : -1;
}

// Where an AI spell lands. Burn kills the biggest threat it can, else goes
// face when that is lethal or nearly so; growth fattens its best attacker.
export function chooseAiSpellTarget(state, card) {
  if (card.effect === 'burn') {
    const killable = state.player.board
      .filter((c) => c.hp <= card.amount)
      .sort((a, b) => b.atk - a.atk)[0];
    if (killable) return { kind: 'creature', uid: killable.uid, owner: 'player' };
    if (state.player.life <= card.amount + 4) return { kind: 'hero', owner: 'player' };
    const biggest = [...state.player.board].sort((a, b) => b.atk - a.atk)[0];
    if (biggest && biggest.atk >= 4) return { kind: 'creature', uid: biggest.uid, owner: 'player' };
    return { kind: 'hero', owner: 'player' };
  }
  if (card.effect === 'grow') {
    const best = [...state.enemy.board].sort((a, b) => b.atk - a.atk)[0];
    if (best) return { kind: 'creature', uid: best.uid, owner: 'enemy' };
  }
  return null;
}

// One attack at a time so the turn can animate step by step. Takes lethal,
// takes free trades, removes huge threats, otherwise goes face — and the
// Guard rule always binds it, which is how the player counters the intent.
export function chooseAiAttack(state) {
  const ready = state.enemy.board.filter((c) => c.ready && c.atk > 0);
  if (ready.length === 0) return null;
  const legal = legalAttackTargets(state, 'enemy');
  const totalFace = ready.reduce((sum, c) => sum + c.atk, 0);

  for (const attacker of ready) {
    if (legal.face && totalFace >= state.player.life) {
      return { attackerUid: attacker.uid, target: { kind: 'hero' } };
    }
    const freeTrade = legal.creatures
      .filter((d) => d.hp <= attacker.atk && d.atk < attacker.hp)
      .sort((a, b) => b.atk - a.atk)[0];
    if (freeTrade) return { attackerUid: attacker.uid, target: { kind: 'creature', uid: freeTrade.uid } };
    const bigThreat = legal.creatures
      .filter((d) => d.atk >= 5 && d.hp <= attacker.atk)
      .sort((a, b) => b.atk - a.atk)[0];
    if (bigThreat) return { attackerUid: attacker.uid, target: { kind: 'creature', uid: bigThreat.uid } };
  }
  const attacker = ready[0];
  if (legal.face) return { attackerUid: attacker.uid, target: { kind: 'hero' } };
  const guard = [...legal.creatures].sort((a, b) => a.hp - b.hp)[0];
  return { attackerUid: attacker.uid, target: { kind: 'creature', uid: guard.uid } };
}
