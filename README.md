# Emberfall Duels

[![competition](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/lerrboyy/emberfall-card-duels-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/lerrboyy/emberfall-card-duels-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

An original lane-battler card duel against the Ashwarden, built for the
make.fun "best card game" bounty. Plain static files — open `game/index.html`
through any static server and play offline, keyboard and mouse, no network.

## How it plays

- Both duellists start at 30 life. Energy grows by one crystal each turn
  (max 10); you draw a card, then play creatures and spells from your hand.
- Creatures land on your board row (max five) and attack enemy creatures
  (both deal their attack to each other) or the Ashwarden's face.
  **Rush** creatures attack the turn they land; **Guard** creatures must be
  attacked first.
- Three factions, told apart by colour **and** sigil shape: Ember (orange
  flame — Rush and burn), Tide (blue wave — card draw and tempo), Grove
  (green leaf — Guard walls and healing).
- **Kindling combo:** the second card of the same faction you play in a turn
  is Kindled — a creature enters with +1/+1, a spell also draws a card. The
  combo tracker shows which factions are primed, so sequencing is a decision.
- **Telegraphed intent:** the banner shows the Ashwarden's planned next move
  (card it will play, where its biggest creature will strike). Counter it
  with a Guard, removal, healing — or race it. Its turn then animates step
  by step.
- Spells: targeted burn, a board-wide ember storm, healing rain, card draw,
  and a +2/+2 growth buff. An empty deck deals escalating fatigue damage, so
  every duel ends.
- Feel: staggered deal-in flips, hover lift, summon pops, attack lunges,
  damage shake with floating numbers, faction spark bursts, an ember-rain
  win flourish, and WebAudio oscillator sound with a mute toggle.
- Controls: click cards/targets, or keys 1–7 to play a card, Space to end
  the turn, Enter to confirm, Esc to cancel, M to mute.

## Structure

- `game/js/cards-data.js` — factions, the 18-card pool, deck building
- `game/js/game-state.js` — match state and the pure rules
- `game/js/opponent-ai.js` — intent planning and the Ashwarden's choices
- `game/js/board-render.js` — DOM for hands, boards, heroes, banners
- `game/js/effects-audio.js` — floating numbers, particles, synthesized sfx
- `game/js/main.js` — boot, input, turn flow, demo hash states
- `game/css/` — table, cards, and overlay styles
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via the vendored make.fun library

## License

MIT — see `LICENSE`.
