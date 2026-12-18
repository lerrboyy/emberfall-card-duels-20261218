// cards-data.js — the three factions, the full card pool, and deck building.
// Factions are told apart by colour AND sigil shape, never by text alone.

export const FACTIONS = {
  ember: {
    id: 'ember', name: 'Ember', sigil: 'flame',
    color: '#ff7a1a', bright: '#ffb347', dark: '#5c2103', deep: '#2b0f02',
    style: 'Rush attacks and burn spells',
  },
  tide: {
    id: 'tide', name: 'Tide', sigil: 'wave',
    color: '#2ea6ff', bright: '#8fd8ff', dark: '#073a63', deep: '#021a30',
    style: 'Card draw and tempo spells',
  },
  grove: {
    id: 'grove', name: 'Grove', sigil: 'leaf',
    color: '#3ecf5a', bright: '#a5f2b0', dark: '#14532a', deep: '#06240f',
    style: 'Guard walls and healing',
  },
};

// type: 'creature' (atk/hp, optional keyword Rush/Guard, optional onPlay)
// type: 'spell' (effect: burn | storm | heal | draw | grow, amount)
export const CARD_POOL = [
  // ---- Ember: fast and fiery ----
  { id: 'cinder-imp', name: 'Cinder Imp', faction: 'ember', cost: 1, type: 'creature', atk: 2, hp: 1, keyword: 'Rush', text: 'Rush. Attacks the turn it lands.' },
  { id: 'ash-hound', name: 'Ash Hound', faction: 'ember', cost: 2, type: 'creature', atk: 3, hp: 2, text: 'It hunts by the smell of smoke.' },
  { id: 'magma-brute', name: 'Magma Brute', faction: 'ember', cost: 4, type: 'creature', atk: 5, hp: 4, text: 'Slow feet, catastrophic fists.' },
  { id: 'pyrewing-drake', name: 'Pyrewing Drake', faction: 'ember', cost: 6, type: 'creature', atk: 6, hp: 5, keyword: 'Rush', text: 'Rush. The sky catches fire first.' },
  { id: 'spark-lash', name: 'Spark Lash', faction: 'ember', cost: 1, type: 'spell', effect: 'burn', amount: 2, text: 'Deal 2 damage to any creature or duellist.' },
  { id: 'ember-storm', name: 'Ember Storm', faction: 'ember', cost: 4, type: 'spell', effect: 'storm', amount: 2, text: 'Deal 2 damage to every enemy creature.' },
  // ---- Tide: draw and tempo ----
  { id: 'mist-sprite', name: 'Mist Sprite', faction: 'tide', cost: 1, type: 'creature', atk: 1, hp: 2, text: 'Half fog, half mischief.' },
  { id: 'reef-caller', name: 'Reef Caller', faction: 'tide', cost: 3, type: 'creature', atk: 2, hp: 4, onPlay: 'draw', text: 'When played, draw a card.' },
  { id: 'wave-knight', name: 'Wave Knight', faction: 'tide', cost: 4, type: 'creature', atk: 4, hp: 5, keyword: 'Guard', text: 'Guard. Enemies must attack this first.' },
  { id: 'deep-leviathan', name: 'Deep Leviathan', faction: 'tide', cost: 7, type: 'creature', atk: 7, hp: 8, text: 'The tide goes out. It does not.' },
  { id: 'tidal-insight', name: 'Tidal Insight', faction: 'tide', cost: 2, type: 'spell', effect: 'draw', amount: 2, text: 'Draw 2 cards.' },
  { id: 'frost-snap', name: 'Frost Snap', faction: 'tide', cost: 2, type: 'spell', effect: 'burn', amount: 3, text: 'Deal 3 damage to any creature or duellist.' },
  // ---- Grove: walls and growth ----
  { id: 'sprout-guardian', name: 'Sprout Guardian', faction: 'grove', cost: 1, type: 'creature', atk: 1, hp: 3, keyword: 'Guard', text: 'Guard. Small shield, brave heart.' },
  { id: 'thorn-stag', name: 'Thorn Stag', faction: 'grove', cost: 3, type: 'creature', atk: 3, hp: 4, text: 'Its antlers remember every winter.' },
  { id: 'elder-treant', name: 'Elder Treant', faction: 'grove', cost: 5, type: 'creature', atk: 4, hp: 8, keyword: 'Guard', text: 'Guard. A forest that walks to war.' },
  { id: 'bloom-hydra', name: 'Bloom Hydra', faction: 'grove', cost: 6, type: 'creature', atk: 5, hp: 7, onPlay: 'heal', text: 'When played, restore 3 life.' },
  { id: 'healing-rain', name: 'Healing Rain', faction: 'grove', cost: 2, type: 'spell', effect: 'heal', amount: 6, text: 'Restore 6 life to your duellist.' },
  { id: 'wild-growth', name: 'Wild Growth', faction: 'grove', cost: 2, type: 'spell', effect: 'grow', amount: 2, text: 'Give a friendly creature +2/+2.' },
];

const BY_ID = new Map(CARD_POOL.map((card) => [card.id, card]));

export function cardById(id) {
  return BY_ID.get(id);
}

// Copies of each card in a 26-card duel deck: cheap cards are common,
// finishers are singletons, so hands stay decision-dense.
const DECK_RECIPE = {
  'cinder-imp': 2, 'ash-hound': 2, 'magma-brute': 1, 'pyrewing-drake': 1,
  'spark-lash': 2, 'ember-storm': 1,
  'mist-sprite': 2, 'reef-caller': 2, 'wave-knight': 1, 'deep-leviathan': 1,
  'tidal-insight': 1, 'frost-snap': 2,
  'sprout-guardian': 2, 'thorn-stag': 2, 'elder-treant': 1, 'bloom-hydra': 1,
  'healing-rain': 1, 'wild-growth': 1,
};

export function buildDeckList() {
  const deck = [];
  for (const [id, copies] of Object.entries(DECK_RECIPE)) {
    for (let i = 0; i < copies; i++) deck.push(id);
  }
  return deck;
}
