// What a piece of clothing can be: types (the outfit slots), kinds (which icon), and the ready-made tags.
// Pure data and small helpers, no browser APIs, so it is tested with node --test.

export const TYPES = [
  { id: 'top', label: 'Tops', one: 'Top', kinds: ['tshirt', 'longsleeve', 'blouse', 'tank', 'croptop', 'sweater', 'hoodie', 'cardigan', 'vest'] },
  { id: 'bottom', label: 'Bottoms', one: 'Bottom', kinds: ['jeans', 'trousers', 'sweatpants', 'skirt', 'shorts', 'leggings'] },
  { id: 'dress', label: 'Dresses', one: 'Dress', kinds: ['dress', 'longdress', 'jumpsuit'] },
  { id: 'shoes', label: 'Shoes', one: 'Shoes', kinds: ['sneakers', 'heels', 'boots', 'flats', 'loafers', 'sandals'] },
  { id: 'outerwear', label: 'Outerwear', one: 'Outerwear', kinds: ['coat', 'jacket', 'blazer', 'puffer'] },
  { id: 'bag', label: 'Bags', one: 'Bag', kinds: ['handbag', 'tote', 'backpack'] },
  { id: 'accessory', label: 'Accessories', one: 'Accessory', kinds: ['hat', 'cap', 'beanie', 'scarf', 'necklace', 'earrings', 'bracelet', 'bow', 'belt', 'sunglasses'] },
];

export const TYPE_IDS = TYPES.map((t) => t.id);

export const KIND_LABELS = {
  tshirt: 'T-shirt', longsleeve: 'Long sleeves', blouse: 'Blouse', tank: 'Tank top', sweater: 'Sweater', hoodie: 'Hoodie', cardigan: 'Cardigan', croptop: 'Crop top', vest: 'Vest',
  jeans: 'Jeans', trousers: 'Trousers', sweatpants: 'Sweatpants', skirt: 'Skirt', shorts: 'Shorts', leggings: 'Leggings',
  dress: 'Dress', longdress: 'Maxi dress', jumpsuit: 'Jumpsuit',
  sneakers: 'Sneakers', heels: 'Heels', boots: 'Boots', flats: 'Flats', loafers: 'Loafers', sandals: 'Sandals',
  coat: 'Coat', jacket: 'Jacket', blazer: 'Blazer', puffer: 'Puffer',
  handbag: 'Handbag', tote: 'Tote', backpack: 'Backpack',
  hat: 'Sun hat', beanie: 'Beanie', scarf: 'Scarf', necklace: 'Necklace', belt: 'Belt', sunglasses: 'Sunglasses',
  cap: 'Cap', earrings: 'Earrings', bracelet: 'Bracelet', bow: 'Hair bow',
};

export function typeOf(kind) {
  return TYPES.find((t) => t.kinds.includes(kind))?.id || null;
}

export function defaultKind(type) {
  return TYPES.find((t) => t.id === type)?.kinds[0] || 'tshirt';
}

// Weather / season chips. An item with none of them counts as "any weather".
// glyph: its little drawing (src/glyphs.js), never an emoji.
export const WEATHER_TAGS = [
  { id: 'summer', label: 'Summer', glyph: 'sun' },
  { id: 'spring', label: 'Spring', glyph: 'tulip' },
  { id: 'autumn', label: 'Autumn', glyph: 'leaf' },
  { id: 'winter', label: 'Winter', glyph: 'snowflake' },
  { id: 'rainy', label: 'Rainy', glyph: 'umbrella' },
];

// Occasions (where you're going: the picker on Today, a hard filter) and styles (how it feels: a tag).
// Both live in item.moods; the ids never change, so old saves keep working.
export const OCCASION_TAGS = [
  { id: 'casual', label: 'Casual', glyph: 'daisy' },
  { id: 'work', label: 'Work', glyph: 'briefcase' },
  { id: 'date', label: 'Date night', glyph: 'letter' },
  { id: 'party', label: 'Party', glyph: 'balloon' },
  { id: 'sporty', label: 'Gym', glyph: 'sneaker' },
  { id: 'lounge', label: 'Lounge', glyph: 'cloud' },
];
export const STYLE_TAGS = [
  { id: 'cozy', label: 'Cozy', glyph: 'mug' },
  { id: 'cute', label: 'Cute', glyph: 'bow' },
  { id: 'chic', label: 'Chic', glyph: 'pearls' },
];
export const MOOD_TAGS = [...OCCASION_TAGS, ...STYLE_TAGS];
export const OCCASIONS = OCCASION_TAGS.map((o) => o.id);
export const isOccasion = (id) => OCCASIONS.includes(id);
export const occasionLabel = (id) => MOOD_TAGS.find((m) => m.id === id)?.label || id;

// ---------- Which occasions a piece is for ----------
// Your own tags win. A piece you haven't tagged gets a guess: from words in its name first ("sequin",
// "gym", "tailored"), else from its kind. The guess is shown as a guess, and one tap on a chip makes it yours.
const KIND_OCCASIONS = {
  tshirt: ['casual', 'sporty', 'lounge'], longsleeve: ['casual', 'lounge'], tank: ['casual', 'sporty', 'date', 'party'], croptop: ['casual', 'date', 'party'],
  blouse: ['work', 'date'], sweater: ['casual', 'work', 'lounge'], hoodie: ['casual', 'sporty', 'lounge'], cardigan: ['casual', 'work', 'lounge'], vest: ['work'],
  jeans: ['casual', 'date'], trousers: ['work'], sweatpants: ['lounge', 'sporty'], skirt: ['casual', 'work', 'date', 'party'], shorts: ['casual', 'sporty', 'lounge'], leggings: ['sporty', 'lounge', 'casual'],
  dress: ['casual', 'date', 'party'], longdress: ['casual', 'date', 'party'], jumpsuit: ['casual', 'date', 'party'],
  sneakers: ['casual', 'sporty', 'lounge'], heels: ['date', 'party', 'work'], boots: ['casual', 'work', 'date', 'party'], flats: ['casual', 'work', 'date'], loafers: ['work', 'casual'], sandals: ['casual', 'lounge'],
  coat: ['casual', 'work', 'date', 'party'], jacket: ['casual', 'date', 'party'], blazer: ['work'], puffer: ['casual', 'sporty', 'lounge'],
  handbag: ['work', 'date', 'party'], tote: ['casual', 'work'], backpack: ['casual', 'sporty'],
  hat: ['casual'], cap: ['casual', 'sporty'], beanie: ['casual', 'lounge', 'sporty'], scarf: ['casual', 'work', 'date'],
  necklace: ['work', 'date', 'party'], earrings: ['work', 'date', 'party', 'casual'], bracelet: ['casual', 'work', 'date', 'party'], bow: ['casual', 'date'], belt: ['casual', 'work', 'date'], sunglasses: ['casual'],
};
// Words in a name that say the occasion outright (they replace the kind's guess).
const NAME_OCCASIONS = [
  [/\b(sequins?|glitter\w*|sparkl\w*|metallic|cocktail|clubbing|party|bodycon|corset|satin|slip|velvet|clutch|strappy)\b/, ['party', 'date']],
  [/\b(mini)\b/, ['casual', 'date', 'party']],
  [/\b(gym|sports?|running|training|yoga|athletic|workout|tennis|pilates)\b/, ['sporty']],
  [/\b(office|work|business|tailored|pencil|suit|smart|blazer)\b/, ['work']],
  [/\b(pyjamas?|pajamas?|pjs?|lounge\w*|fluffy|fleece|sleep\w*|slippers?)\b/, ['lounge']],
];
export function guessOccasions(item) {
  const name = String(item?.name || '').toLowerCase();
  const hit = [...new Set(NAME_OCCASIONS.filter(([re]) => re.test(name)).flatMap(([, o]) => o))];
  if (hit.length) return hit;
  return [...(KIND_OCCASIONS[item?.kind] || ['casual'])];
}
// Your own occasion tags on a piece (moods or custom tags), or [] if you haven't tagged any.
export const taggedOccasions = (item) => [...new Set([...(item?.moods || []), ...(item?.tags || [])].filter(isOccasion))];
export const occasionsGuessed = (item) => !taggedOccasions(item).length;
export function occasionsOf(item) {
  const own = taggedOccasions(item);
  return own.length ? own : guessOccasions(item);
}
// Is this piece for this occasion (or style)? The hard filter behind the Today picker and the closet filter.
export function forOccasion(item, id) {
  if (!id) return true;
  if (isOccasion(id)) return occasionsOf(item).includes(id);
  return moodsOf(item).includes(id) || (item.tags || []).includes(id);
}

// Words in a typed name → kind. The garment is the last of them ("dress pants" are trousers, "denim jacket"
// a jacket, "t-shirt dress" a dress); a longer phrase beats a shorter one that ends at the same place.
const KIND_WORDS = [
  ['dress shoes', 'loafers'], ['dress shoe', 'loafers'], ['tote bag', 'tote'], ['tank top', 'tank'], ['puffer jacket', 'puffer'], ['puffer coat', 'puffer'],
  ['shoes', 'sneakers'], ['shoe', 'sneakers'],
  ['maxi dress', 'longdress'], ['maxi', 'longdress'], ['gown', 'longdress'], ['sundress', 'dress'], ['dress', 'dress'], ['jumpsuit', 'jumpsuit'], ['romper', 'jumpsuit'], ['playsuit', 'jumpsuit'], ['overalls', 'jumpsuit'], ['dungarees', 'jumpsuit'],
  ['long sleeve blouse', 'blouse'], ['long sleeve sweater', 'sweater'], ['long sleeve cardigan', 'cardigan'], ['long sleeve hoodie', 'hoodie'], ['long sleeve crop top', 'croptop'],
  ['long sleeve', 'longsleeve'], ['henley', 'longsleeve'], ['thermal top', 'longsleeve'], ['thermal shirt', 'longsleeve'], ['thermal tee', 'longsleeve'], ['ls', 'longsleeve'],
  ['t-shirt', 'tshirt'], ['tshirt', 'tshirt'], ['tee', 'tshirt'], ['crop top', 'croptop'], ['cropped tee', 'croptop'], ['sweater vest', 'vest'], ['waistcoat', 'vest'], ['puffer vest', 'puffer'], ['vest', 'vest'], ['camisole', 'tank'], ['cami', 'tank'], ['tank', 'tank'],
  ['blouse', 'blouse'], ['shirt', 'blouse'], ['button', 'blouse'], ['top', 'tshirt'], ['bodysuit', 'tank'], ['sports bra', 'tank'], ['bralette', 'tank'], ['bra', 'tank'],
  ['sweatshirt', 'hoodie'], ['sweat shirt', 'hoodie'], ['crewneck', 'hoodie'], ['hoodie', 'hoodie'], ['cardigan', 'cardigan'], ['cardi', 'cardigan'], ['sweater', 'sweater'], ['jumper', 'sweater'], ['knit', 'sweater'], ['pullover', 'sweater'], ['turtleneck', 'sweater'],
  ['jeans', 'jeans'], ['denim', 'jeans'], ['shorts', 'shorts'],
  // Sweats before "pants", so "track pants" is sweatpants, and after shorts, so "sweat shorts" stay shorts.
  ['sweatpants', 'sweatpants'], ['sweat pants', 'sweatpants'], ['jogger', 'sweatpants'], ['jogging bottom', 'sweatpants'], ['trackpants', 'sweatpants'], ['track pants', 'sweatpants'], ['trackies', 'sweatpants'], ['tracksuit bottom', 'sweatpants'], ['sweat', 'sweatpants'],
  ['trousers', 'trousers'], ['pants', 'trousers'], ['slacks', 'trousers'],
  ['skirt', 'skirt'], ['leggings', 'leggings'], ['tights', 'leggings'],
  ['sneakers', 'sneakers'], ['trainers', 'sneakers'], ['runners', 'sneakers'], ['heels', 'heels'], ['pumps', 'heels'], ['stilettos', 'heels'], ['wedges', 'heels'],
  ['boots', 'boots'], ['booties', 'boots'], ['boot', 'boots'], ['uggs', 'boots'], ['loafers', 'loafers'], ['flats', 'flats'], ['mary janes', 'flats'], ['ballet', 'flats'],
  ['sandals', 'sandals'], ['slides', 'sandals'], ['flip flops', 'sandals'],
  ['puffer', 'puffer'], ['parka', 'puffer'], ['down jacket', 'puffer'], ['coat', 'coat'], ['trench', 'coat'], ['raincoat', 'coat'],
  ['blazer', 'blazer'], ['jacket', 'jacket'], ['bomber', 'jacket'],
  ['backpack', 'backpack'], ['tote', 'tote'], ['purse', 'handbag'], ['handbag', 'handbag'], ['clutch', 'handbag'], ['bag', 'handbag'],
  ['beanie', 'beanie'], ['baseball cap', 'cap'], ['cap', 'cap'], ['hat', 'hat'], ['scarf', 'scarf'], ['necklace', 'necklace'], ['earrings', 'earrings'], ['earring', 'earrings'], ['hoops', 'earrings'], ['studs', 'earrings'], ['bracelet', 'bracelet'], ['bangle', 'bracelet'], ['watch', 'bracelet'], ['hair bow', 'bow'], ['bow', 'bow'], ['scrunchie', 'bow'], ['claw clip', 'bow'], ['hair clip', 'bow'], ['ribbon', 'bow'], ['jewelry', 'necklace'], ['jewellery', 'necklace'],
  ['belt', 'belt'], ['sunglasses', 'sunglasses'], ['shades', 'sunglasses'],
  ['thermal', 'longsleeve'], // last: "thermal leggings" are leggings
];

// Plain nouns that a word before them can make more exact: "tank top" is a tank, "long sleeve tee" long
// sleeves, "tote bag" a tote, "puffer jacket" a puffer (but "denim jacket" stays a jacket: jeans aren't a layer).
const GENERIC = new Set(['top', 'tee', 't-shirt', 'tshirt', 'shirt', 'bag', 'jacket', 'coat', 'shoes', 'shoe']);
const WORD_RES = KIND_WORDS.map(([word, kind]) => ({ word, kind, re: new RegExp(`[ \\-]${word.replace('-', '\\-')}s?(?=[ \\-])`, 'g') }));

// Guess the kind (and so the type) from a typed name. Returns null if nothing matches.
export function guessKind(name) {
  // "long-sleeve", "long sleeved", "longsleeve" all read as "long sleeve". What follows "with", "for",
  // "from" or "by" is about something else ("jumpsuit with belt", "bag for work").
  const lower = String(name || '').toLowerCase().replace(/[^a-z\- ]+/g, ' ').replace(/\blong[- ]?sleeved?\b/g, 'long sleeve');
  const text = ` ${lower.replace(/\s(with|w|for|from|by)\s.*$/, '')} `;
  const hits = [];
  for (const { word, kind, re } of WORD_RES) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) hits.push({ word, kind, start: m.index, end: m.index + m[0].length, len: m[0].length });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.end - a.end || b.len - a.len);
  const last = hits[0];
  if (GENERIC.has(last.word)) {
    const before = hits.find((h) => h.end <= last.start + 1 && !GENERIC.has(h.word) && typeOf(h.kind) === typeOf(last.kind));
    if (before) return before.kind;
  }
  return last.kind;
}

// Fabric pattern from a typed name ("striped tee", "floral dress", "denim jacket").
const PATTERN_WORDS = [
  ['stripe', 'stripes'], ['striped', 'stripes'], ['breton', 'stripes'], ['pinstripe', 'stripes'],
  ['floral', 'floral'], ['flower', 'floral'], ['flowery', 'floral'], ['ditsy', 'floral'],
  ['plaid', 'plaid'], ['check', 'plaid'], ['checked', 'plaid'], ['checkered', 'plaid'], ['gingham', 'plaid'], ['tartan', 'plaid'], ['flannel', 'plaid'],
  ['polka', 'dots'], ['dot', 'dots'], ['dotted', 'dots'], ['spotted', 'dots'], ['spotty', 'dots'],
  ['knit', 'knit'], ['knitted', 'knit'], ['cable', 'knit'], ['chunky', 'knit'], ['wool', 'knit'], ['woolly', 'knit'], ['crochet', 'knit'],
  ['denim', 'denim'], ['jeans', 'denim'], ['chambray', 'denim'],
  ['leather', 'leather'], ['pleather', 'leather'], ['patent', 'leather'], ['vinyl', 'leather'],
  ['satin', 'satin'], ['silk', 'satin'], ['silky', 'satin'], ['velvet', 'satin'],
];

export function guessPattern(name) {
  const words = String(name || '').toLowerCase().split(/[^a-z]+/);
  for (const [w, p] of PATTERN_WORDS) if (words.includes(w) || words.includes(w + 's')) return p;
  return null;
}

// Weather tags a kind usually suits, offered as a starting point when an item is added by name.
export function suggestedWeather(kind) {
  switch (kind) {
    case 'tank': case 'croptop': case 'shorts': case 'sandals': case 'hat': case 'cap': case 'sunglasses': return ['summer'];
    case 'sweater': case 'hoodie': case 'cardigan': case 'sweatpants': return ['autumn', 'winter'];
    case 'puffer': case 'beanie': case 'scarf': return ['winter'];
    case 'coat': return ['autumn', 'winter', 'rainy'];
    case 'boots': return ['autumn', 'winter', 'rainy'];
    case 'jacket': case 'blazer': case 'vest': return ['spring', 'autumn'];
    case 'longsleeve': return ['spring', 'autumn', 'winter'];
    default: return [];
  }
}

// Moods a kind implies when the item has none of its own (offered when added by name, used by the
// generator and the Mood filter). Only kinds with a clear feel are listed.
// Styles only: occasions are guessed by guessOccasions() and never written onto a piece for you.
export const KIND_MOODS = { sweatpants: ['cozy'], hoodie: ['cozy'] };
// What older versions wrote onto new pieces as their moods; read as "not tagged by you" (see model.js).
export const OLD_SUGGESTED = { sweatpants: ['cozy', 'lounge'], hoodie: ['cozy', 'casual'] };
export const suggestedMoods = (kind) => [...(KIND_MOODS[kind] || [])];
// An item's moods: its own, or the ones its kind implies.
export const moodsOf = (item) => (item.moods?.length ? item.moods : KIND_MOODS[item.kind] || []);
// An item's weather: its own tags, or the ones its kind suggests.
export const weatherOf = (item) => (item.weather?.length ? item.weather : suggestedWeather(item.kind));

// Kinds that look right (or wrong) together, beyond colour: sweatpants with a hoodie and sneakers, not with heels.
const GOOD_WITH = {
  // A long-sleeve top layers under a jacket or coat and goes with jeans and sweatpants.
  longsleeve: ['jeans', 'sweatpants', 'trousers', 'leggings', 'jacket', 'coat', 'puffer', 'vest', 'cardigan', 'blazer', 'sneakers', 'boots', 'loafers', 'beanie', 'scarf'],
  sweatpants: ['hoodie', 'sweater', 'tshirt', 'cardigan', 'croptop', 'tank', 'sneakers', 'puffer', 'beanie', 'cap', 'tote', 'backpack', 'scarf', 'longsleeve'],
};
const BAD_WITH = { sweatpants: ['heels', 'blazer', 'blouse', 'loafers', 'vest', 'sandals'] };
const BEST_WITH = { sweatpants: ['hoodie', 'sweater', 'sneakers'] }; // the classic: a hoodie or sweatshirt and sneakers
export function pairStyle(a, b) {
  if (BEST_WITH[a]?.includes(b) || BEST_WITH[b]?.includes(a)) return 1.25;
  if (GOOD_WITH[a]?.includes(b) || GOOD_WITH[b]?.includes(a)) return 1.12;
  if (BAD_WITH[a]?.includes(b) || BAD_WITH[b]?.includes(a)) return 0.6;
  return 1;
}
