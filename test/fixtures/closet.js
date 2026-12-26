// A real-looking closet for the occasion tests: party, business casual, casual, gym and lounge pieces,
// added the way people add them (typed names, mostly without any occasion tags), plus a few tagged by hand.
import { emptyState, addItem, itemFromName } from '../../src/model.js';

export const TODAY = '2026-12-26';

// [name, occasions tagged by hand (null = left as the app guessed)]
export const PIECES = [
  // Party
  ['Black sequin top', null],
  ['Silver satin cami', null],
  ['Black mini skirt', null],
  ['Red satin slip dress', null],
  ['Strappy black heels', null],
  ['Gold clutch', null],
  ['Sparkly hoop earrings', null],
  // Business casual
  ['White button shirt', null],
  ['Navy blazer', null],
  ['Grey tailored trousers', null],
  ['Black pencil skirt', null],
  ['Tan loafers', null],
  ['Camel wool coat', null],
  ['Brown leather work tote', null],
  // Casual
  ['White tee', null],
  ['Striped long sleeve tee', null],
  ['Blue jeans', null],
  ['Denim shorts', null],
  ['White sneakers', null],
  ['Denim jacket', null],
  ['Canvas tote', null],
  // Gym
  ['Black gym leggings', null],
  ['Pink sports bra', null],
  ['Running shoes', null],
  ['Grey gym shorts', null],
  ['Training tank', null],
  // Lounge
  ['Grey sweatpants', null],
  ['Oversized hoodie', null],
  ['Fluffy slides', null],
  // Tagged by hand
  ['Green wrap dress', ['date', 'party']],
  ['Cream knit sweater', ['casual', 'work']],
];

export function occasionCloset() {
  const s = emptyState();
  for (const [name, tags] of PIECES) {
    const fields = itemFromName(name);
    if (tags) fields.moods = tags;
    addItem(s, fields, TODAY);
  }
  return s;
}
