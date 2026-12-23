// Shopping gaps: what the closet is missing, found from what is in it. Each gap says why and
// suggests a piece that can go straight onto the wishlist.
import { isNeutral, harmony, PALETTE } from './colour.js?v=202612230351';

const hex = (id) => PALETTE.find((p) => p.id === id).hex;

export function findGaps(state) {
  const items = state.items;
  const of = (type) => items.filter((i) => i.type === type);
  const tops = of('top'), bottoms = of('bottom'), dresses = of('dress'), shoes = of('shoes'), outer = of('outerwear'), bags = of('bag');
  const has = (list, season) => list.some((i) => !i.weather.filter((w) => w !== 'rainy').length || i.weather.includes(season));
  const gaps = [];
  const add = (id, title, why, wish) => gaps.push({ id, title, why, wish });
  if (items.length < 3) return gaps; // too early to tell

  if (!shoes.length) add('shoes', 'A pair of everyday shoes', 'Every outfit needs shoes, and there are none yet.', { name: 'White sneakers', kind: 'sneakers', colour: hex('white') });
  if (tops.length >= 3 && bottoms.length <= 1) add('bottoms', 'Another bottom', `${tops.length} tops share ${bottoms.length || 'no'} bottom${bottoms.length === 1 ? '' : 's'}, so outfits repeat.`, { name: 'Blue jeans', kind: 'jeans', colour: hex('denim') });
  if (bottoms.length >= 3 && tops.length <= 2) add('tops', 'A few more tops', 'More bottoms than tops: a top or two makes many new outfits.', { name: 'Cream knit top', kind: 'sweater', colour: hex('cream') });
  if (bottoms.length && !bottoms.some((b) => isNeutral(b.colour))) add('neutral-bottom', 'A neutral bottom', 'Jeans, black or beige trousers go with every top you have.', { name: 'Black trousers', kind: 'trousers', colour: hex('black') });
  if (tops.length + dresses.length >= 4 && !has(outer, 'winter')) add('coat', 'A warm coat', 'Nothing to wear over your outfits on cold days.', { name: 'Camel coat', kind: 'coat', colour: hex('camel') });
  if (items.length >= 6 && !items.some((i) => i.weather.includes('rainy'))) add('rain', 'Something for rainy days', 'No piece is tagged rainy: boots or a raincoat keep outfits dry.', { name: 'Ankle boots', kind: 'boots', colour: hex('brown') });
  if (shoes.length && !has(shoes, 'summer')) add('summer-shoes', 'Summer shoes', 'Your shoes are all for cooler weather.', { name: 'Strappy sandals', kind: 'sandals', colour: hex('beige') });
  if (items.length >= 8 && !bags.length) add('bag', 'An everyday bag', 'A bag finishes a look in the flat-lay.', { name: 'Tan shoulder bag', kind: 'handbag', colour: hex('camel') });

  // Tops nothing goes with: no bottom whose colour matches well.
  if (bottoms.length) {
    for (const t of tops) {
      if (isNeutral(t.colour)) continue;
      if (!bottoms.some((b) => harmony(t.colour, b.colour) >= 0.7)) {
        add(`match-${t.id}`, `A match for “${t.name}”`, 'None of your bottoms goes with its colour yet.', { name: 'Cream skirt', kind: 'skirt', colour: hex('cream') });
        break; // one at a time is plenty
      }
    }
  }
  // Leave out gaps already on the wishlist.
  const wished = new Set(state.wishlist.map((w) => w.name.toLowerCase()));
  return gaps.filter((g) => !wished.has(g.wish.name.toLowerCase()));
}
