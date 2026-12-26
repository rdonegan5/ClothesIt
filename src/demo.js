// A sample closet, shown with ?demo (for screenshots and for trying the app). It is never saved.
import { emptyState, addItem, saveOutfit, wear, addWish, todayISO } from './model.js?v=202612260818';
import { guessPattern } from './catalog.js?v=202612260818';
import { paletteById } from './colour.js?v=202612260818';

const c = (id) => paletteById(id).hex;

export function demoState(today = todayISO()) {
  const s = emptyState();
  const add = (name, kind, colour, weather = [], moods = [], extra = {}) => addItem(s, { name, kind, type: undefined, colour: c(colour), pattern: guessPattern(name) || 'plain', weather, moods, ...extra }, today);
  const pinkCardi = add('Pink cardigan', 'cardigan', 'pink', ['spring', 'autumn'], ['cozy', 'cute'], { favourite: true });
  const creamKnit = add('Cream knit sweater', 'sweater', 'cream', ['autumn', 'winter'], ['cozy', 'casual']);
  const whiteTee = add('White tee', 'tshirt', 'white', [], ['casual', 'sporty']);
  const blouse = add('Blush silk blouse', 'blouse', 'blush', ['spring', 'summer'], ['chic', 'work', 'date']);
  const tank = add('Black cami', 'tank', 'black', ['summer'], ['date', 'party']);
  const hoodie = add('Grey hoodie', 'hoodie', 'grey', ['autumn', 'winter'], ['lounge', 'sporty', 'cozy']);
  const jeans = add('Blue jeans', 'jeans', 'denim', [], ['casual']);
  const trousers = add('Beige trousers', 'trousers', 'beige', ['spring', 'autumn'], ['work', 'chic']);
  const skirt = add('Plaid pleated skirt', 'skirt', 'sage', ['spring', 'summer'], ['cute', 'date']);
  const shorts = add('Denim shorts', 'shorts', 'denim', ['summer'], ['casual']);
  const redDress = add('Red floral dress', 'dress', 'red', ['summer', 'spring'], ['date', 'party', 'cute'], { favourite: true });
  add('Lilac maxi dress', 'longdress', 'lilac', ['summer'], ['chic', 'date']);
  const sneakers = add('White sneakers', 'sneakers', 'white', [], ['casual', 'sporty']);
  const boots = add('Brown ankle boots', 'boots', 'brown', ['autumn', 'winter', 'rainy'], ['casual', 'chic']);
  const flats = add('Ballet flats', 'flats', 'beige', ['spring', 'summer'], ['cute', 'work']);
  add('Strappy heels', 'heels', 'burgundy', [], ['date', 'party']);
  add('Black leggings', 'leggings', 'black', [], ['sporty', 'lounge']);
  add('Black puffer', 'puffer', 'black', ['winter'], ['sporty', 'casual']);
  const coat = add('Camel coat', 'coat', 'camel', ['autumn', 'winter', 'rainy'], ['chic', 'work', 'casual', 'date', 'party']);
  add('Denim jacket', 'jacket', 'denim', ['spring', 'autumn'], ['casual', 'date']);
  const bag = add('Tan shoulder bag', 'handbag', 'camel', [], ['chic', 'work']);
  add('Canvas tote', 'tote', 'cream', [], ['casual']);
  add('Navy striped tee', 'tshirt', 'cream', ['spring', 'summer'], ['casual', 'cute'], { colour2: c('navy') });
  add('Pink beanie', 'beanie', 'pink', ['winter'], ['cozy', 'cute']);
  const necklace = add('Gold necklace', 'necklace', 'mustard', [], ['date', 'chic']);
  add('Cat-eye sunglasses', 'sunglasses', 'black', ['summer'], ['chic']);
  hoodie.laundry = true;

  const l1 = saveOutfit(s, { top: pinkCardi.id, bottom: jeans.id, shoes: sneakers.id, bag: bag.id }, { name: 'Sunday café', mood: 'cozy' }, today);
  const l2 = saveOutfit(s, { dress: redDress.id, shoes: flats.id, accessory: necklace.id }, { name: 'Date night', mood: 'date' }, today);
  const l3 = saveOutfit(s, { outer: coat.id, top: blouse.id, bottom: trousers.id, shoes: boots.id, bag: bag.id }, { name: 'Office, rainy', mood: 'work' }, today);
  saveOutfit(s, { top: creamKnit.id, bottom: skirt.id, shoes: boots.id }, { name: 'Pumpkin patch', mood: 'cute' }, today);
  saveOutfit(s, { top: tank.id, bottom: shorts.id, shoes: sneakers.id }, { name: 'Beach day', mood: 'casual' }, today);

  const back = (n) => {
    const d = new Date(today + 'T12:00:00');
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };
  wear(s, back(1), Object.values(l1.pieces), { outfitId: l1.id, note: 'Brunch with the girls ☕' });
  wear(s, back(3), Object.values(l3.pieces), { outfitId: l3.id });
  wear(s, back(6), Object.values(l2.pieces), { outfitId: l2.id, note: 'Anniversary dinner 💕' });
  wear(s, back(8), [whiteTee.id, jeans.id, sneakers.id]);
  wear(s, back(11), [creamKnit.id, trousers.id, boots.id, coat.id]);
  wear(s, back(13), [blouse.id, skirt.id, flats.id]);

  // Wishes with shop links, as they look once a preview has come back (the sample never asks for one).
  const t = Date.parse(today + 'T09:00:00Z');
  const kneeBoots = addWish(s, { name: 'Black leather knee boots', note: 'Size 8', link: 'https://www.etsy.com/listing/sample-boots' }, today);
  kneeBoots.preview = { title: 'Black leather knee boots', image: null, icon: null, site: 'Etsy', price: 89, currency: 'USD', fetchedAt: t };
  kneeBoots.drop = { from: 112, to: 89, at: t };
  const slip = addWish(s, { name: 'Pink satin slip skirt', link: 'https://www.depop.com/products/sample-slip-skirt' }, today);
  slip.preview = { title: 'Pink satin slip skirt', image: null, icon: null, site: 'Depop', price: 24, currency: 'USD', fetchedAt: t };
  addWish(s, { name: 'Cream cable knit cardigan', note: 'Oversized', price: 45, currency: 'USD' }, today);
  s.settings.unit = 'F';
  return s;
}
