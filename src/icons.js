// Soft hand-drawn line icons for clothes without a photo, tinted to the item's colour.
// Each icon is an outline (filled with the colour, printed a little off-register like a riso print)
// plus detail lines. A gentle wobble filter makes the lines look drawn by hand.
import { mix, luminance, paletteById } from './colour.js?v=202612220658';

// 64×64 drawings. `o` is the outline, `d` the details, `dots` small buttons [x, y].
const SHAPES = {
  tshirt: {
    o: 'M22 10 Q14 12 7 21 Q9 27 13 30 L18 26.5 Q17 41 18.5 55 Q32 57.5 45.5 55 Q47 41 46 26.5 L51 30 Q55 27 57 21 Q50 12 42 10 Q38 16.5 32 16.5 Q26 16.5 22 10 Z',
    // Short sleeves: a hem band across each sleeve end, so they read as short.
    d: 'M24 11 Q32 19 40 11 M18 26.5 Q16.5 23 14.5 20.5 M46 26.5 Q47.5 23 49.5 20.5 M9.4 24.4 L14.6 28 M54.6 24.4 L49.4 28',
  },
  // Long sleeves: a fitted tee with slim sleeves down to the wrists and cuffs (no knit, no hem band: not a sweater).
  longsleeve: {
    o: 'M22.5 10 Q15.5 11.5 12.5 15 Q9 31 7.2 51 L13.6 52.2 Q16 38.5 18.2 26.5 Q17.6 41 18.6 55.5 Q32 58 45.4 55.5 Q46.4 41 45.8 26.5 Q48 38.5 50.4 52.2 L56.8 51 Q55 31 51.5 15 Q48.5 11.5 41.5 10 Q37.5 16.5 32 16.5 Q26.5 16.5 22.5 10 Z',
    d: 'M24.5 11 Q32 18.5 39.5 11 M7.6 47.6 L14.1 48.8 M56.4 47.6 L49.9 48.8 M18.2 26.5 Q17.2 20.5 15 16.5 M45.8 26.5 Q46.8 20.5 49 16.5',
  },
  blouse: {
    o: 'M23 9 Q15 11 12.5 14 Q9 24 7.5 34 L13 36 Q16 28 18 23 Q17 40 18.5 55.5 Q32 58 45.5 55.5 Q47 40 46 23 Q48 28 51 36 L56.5 34 Q55 24 51.5 14 Q49 11 41 9 L32 19 Z',
    d: 'M23 9 L27.5 21 L32 19 L36.5 21 L41 9 M32 19 L32 55',
    dots: [[34.5, 28], [34.5, 36], [34.5, 44]],
  },
  tank: {
    o: 'M24 7 Q25 19 18.5 24 Q17.5 40 18.5 55.5 Q32 58 45.5 55.5 Q46.5 40 45.5 24 Q39 19 40 7 L37 7 Q35 17 32 17 Q29 17 27 7 Z',
    // No sleeves: binding round the armholes.
    d: 'M20 47 Q32 49.5 44 47 M26.4 8 Q27.2 19.6 20.6 25.4 M37.6 8 Q36.8 19.6 43.4 25.4',
  },
  sweater: {
    o: 'M22 10 Q14 12 11.5 15 Q7 30 8.5 50 L15 51 Q16.5 37 18 27 Q17.5 41 18.5 54 Q32 56 45.5 54 Q46.5 41 46 27 Q47.5 37 49 51 L55.5 50 Q57 30 52.5 15 Q50 12 42 10 Q37 15 32 15 Q27 15 22 10 Z',
    d: 'M23.5 11 Q32 18 40.5 11 M18.5 49.5 Q32 51.5 45.5 49.5 M9 46 L15.2 46.6 M55 46 L48.8 46.6 M24 30 Q26 32 24 34 M32 30 Q34 32 32 34 M40 30 Q42 32 40 34',
  },
  hoodie: {
    o: 'M22 11 Q14 13 11.5 16 Q7 31 8.5 50 L15 51 Q16.5 38 18 28 Q17.5 42 18.5 55 Q32 57 45.5 55 Q46.5 42 46 28 Q47.5 38 49 51 L55.5 50 Q57 31 52.5 16 Q50 13 42 11 Q41 3 32 3 Q23 3 22 11 Z',
    d: 'M22 11 Q25 19 32 19 Q39 19 42 11 M29 19 L28.5 26 M35 19 L35.5 26 M23 41 L41 41 L43 49 L21 49 Z M9 46.5 L15.3 47.2 M55 46.5 L48.7 47.2',
  },
  cardigan: {
    o: 'M22 10 Q14 12 11.5 15 Q7 30 8.5 50 L15 51 Q16.5 37 18 27 Q17.5 41 18.5 54 Q32 56 45.5 54 Q46.5 41 46 27 Q47.5 37 49 51 L55.5 50 Q57 30 52.5 15 Q50 12 42 10 L32 30 Z',
    d: 'M32 30 L32 54.5 M18.5 49.5 L45.5 49.5',
    dots: [[34.5, 35], [34.5, 42]],
  },
  jeans: {
    o: 'M18.5 8 L45.5 8 Q47.5 32 48.5 57.5 L36.5 58 Q35 40 32 25 Q29 40 27.5 58 L15.5 57.5 Q16.5 32 18.5 8 Z',
    d: 'M18.3 13.5 L45.7 13.5 M20 13.5 Q21.5 20 27 20 M44 13.5 Q42.5 20 37 20 M32 13.5 L32 25',
  },
  trousers: {
    o: 'M19 8 L45 8 Q48 32 50.5 57.5 L38 58 Q35.5 40 32 24 Q28.5 40 26 58 L13.5 57.5 Q16 32 19 8 Z',
    d: 'M18.8 13.5 L45.2 13.5 M26 13.5 L27.5 40 M38 13.5 L36.5 40',
  },
  leggings: {
    o: 'M20 8 L44 8 Q45 32 42 57.5 L35 57.5 Q34 38 32 24 Q30 38 29 57.5 L22 57.5 Q19 32 20 8 Z',
    d: 'M19.8 13 L44.2 13',
  },
  // Relaxed legs, a gathered elastic waist with a drawstring, cuffed ankles.
  sweatpants: {
    o: 'M18 8 L46 8 Q49.5 30 48.5 51.5 Q49.5 55 47.5 57.5 L37 57.5 Q35.2 55 36.2 51.5 Q35 38 32 25 Q29 38 27.8 51.5 Q28.8 55 27 57.5 L16.5 57.5 Q14.5 55 15.5 51.5 Q14.5 30 18 8 Z',
    d: 'M17.6 14 L46.4 14 M21 8.5 L21 13.5 M25.5 8.5 L25.5 13.5 M38.5 8.5 L38.5 13.5 M43 8.5 L43 13.5 M30.5 14 Q30 19 28 22.5 M33.5 14 Q34 19 36 22.5 M15.6 51.5 L27.8 51.5 M36.2 51.5 L48.4 51.5 M19.5 17.5 Q21 23 25.5 23.5',
  },
  skirt: {
    o: 'M22 10 L42 10 Q48 30 54.5 49.5 Q32 56 9.5 49.5 Q16 30 22 10 Z',
    d: 'M21.3 16 L42.7 16 M27.5 16 Q25 34 22.5 52.5 M36.5 16 Q39 34 41.5 52.5 M32 16 L32 54',
  },
  shorts: {
    o: 'M17 12 L47 12 Q49 27 51 42.5 L36.5 44.5 Q35 34 32 27 Q29 34 27.5 44.5 L13 42.5 Q15 27 17 12 Z',
    d: 'M16.6 18 L47.4 18 M32 18 L32 27 M19 18 Q20.5 23 25 23 M45 18 Q43.5 23 39 23',
  },
  dress: {
    o: 'M25 5.5 Q25.5 11 26 14 Q20.5 20 23 28 Q17 42 11.5 55.5 Q32 61 52.5 55.5 Q47 42 41 28 Q43.5 20 38 14 Q38.5 11 39 5.5 L36.5 5.5 Q34.5 12 32 12 Q29.5 12 27.5 5.5 Z',
    d: 'M23 28 Q32 31.5 41 28 M28 31 Q25 44 21 57.5 M36 31 Q39 44 43 57.5',
  },
  longdress: {
    o: 'M26 4 Q26.5 9 27 12 Q22 18 24 25 Q19 42 16 60 Q32 63 48 60 Q45 42 40 25 Q42 18 37 12 Q37.5 9 38 4 L35.5 4 Q34 10 32 10 Q30 10 28.5 4 Z',
    d: 'M24 25 Q32 28 40 25 M29 28 Q27 44 25 61 M35 28 Q37 44 39 61',
  },
  sneakers: {
    o: 'M7.5 41 Q7.5 31 13.5 28.5 L24 26 Q28.5 32.5 36.5 32.5 L45 34 Q56.5 36 57 44 L57 48.5 L7.5 48.5 Z',
    d: 'M7.6 44 L56.9 44 M22 29.5 L26 34 M26.5 28 L30.5 33 M14 34 Q12 38 14 41',
  },
  heels: {
    o: 'M7 49 Q9 40 20 37.5 Q28.5 36.5 35 42 L49 30.5 Q54.5 28 56.5 33.5 L54.5 38.5 L52.5 55 L50 55 L50.5 41.5 L38.5 50.5 L9 50.5 Z',
    d: 'M20 37.5 Q15 42 15.5 50',
  },
  boots: {
    o: 'M21.5 6 L38.5 6 Q38.5 22 38.5 35.5 Q50.5 37.5 54.5 44.5 L54.5 52.5 L18 52.5 Q18.5 45 18 40 Q20 23 21.5 6 Z',
    d: 'M18.2 48 L54.4 48 M21 11 L38.5 11 M38.5 35.5 Q36 40 30 41',
  },
  flats: {
    o: 'M7.5 45 Q9.5 35 21 34.5 L40 36 Q54 36 56.5 44.5 L54.5 48.5 L10 48.5 Q7.5 48 7.5 45 Z',
    d: 'M21 34.5 Q26 40 34 36.5 M25 36.5 Q23.5 33 26.5 33 Q28 35 25 36.5 Q27.5 39 25.5 40.5',
  },
  sandals: {
    o: 'M7.5 48 Q8 43.5 14 43.5 L53.5 43.5 Q58.5 45 56.5 50.5 L10 50.5 Q7.5 50 7.5 48 Z',
    d: 'M17 43.5 Q21.5 31 30.5 43.5 M35 43.5 Q42 32.5 49 43.5 M23 37.5 L42 38.5',
  },
  coat: {
    o: 'M24 6 Q15 8 13.5 10.5 Q9.5 27 8 44 L15 45 Q16.5 33 18 24 Q17.5 41 18 58 L46 58 Q46.5 41 46 24 Q47.5 33 49 45 L56 44 Q54.5 27 50.5 10.5 Q49 8 40 6 L32 18 Z',
    d: 'M24 6 L28 22 L32 18 L36 22 L40 6 M32 18 L32 58 M18 36 L46 36',
    dots: [[35, 28], [35, 44], [35, 51]],
  },
  jacket: {
    o: 'M24 8 Q15 10 13.5 12.5 Q9.5 28 8.5 44 L15 45 Q16.5 33 18 25 Q17.5 37 18 49 L46 49 Q46.5 37 46 25 Q47.5 33 49 45 L55.5 44 Q54.5 28 50.5 12.5 Q49 10 40 8 L32 20 Z',
    d: 'M24 8 L28 24 L32 20 L36 24 L40 8 M32 20 L32 49 M20.5 40 L27 40 M37 40 L43.5 40',
  },
  puffer: {
    o: 'M22 9 Q13 11 11 15 Q6.5 30 8 48 L15 49 Q16.5 37 18 28 Q17 41 18 54 Q32 56.5 46 54 Q47 41 46 28 Q47.5 37 49 49 L56 48 Q57.5 30 53 15 Q51 11 42 9 Q37 13 32 13 Q27 13 22 9 Z',
    d: 'M18.5 22 Q32 24.5 45.5 22 M18.2 31 Q32 33.5 45.8 31 M18 40 Q32 42.5 46 40 M18 48.5 Q32 51 46 48.5 M32 13 L32 55.5',
  },
  handbag: {
    o: 'M12 27 L52 27 Q50.5 42 48 56 L16 56 Q13.5 42 12 27 Z',
    d: 'M21.5 27 Q21 12.5 32 12.5 Q43 12.5 42.5 27 M12.6 33 L51.4 33 M29 33 L29 38 L35 38 L35 33',
  },
  tote: {
    o: 'M14 25 L50 25 Q49.5 42 48 58 L16 58 Q14.5 42 14 25 Z',
    d: 'M21 25 Q20 9 26 9 Q30 9 29.5 25 M34.5 25 Q34 9 38 9 Q44 9 43 25 M20 47 Q32 50 44 47',
  },
  backpack: {
    o: 'M16 20 Q16 10 32 10 Q48 10 48 20 L48.5 56 Q32 58 15.5 56 Z',
    d: 'M27.5 10.5 Q27 4.5 32 4.5 Q37 4.5 36.5 10.5 M21.5 36 L42.5 36 L42 52 L22 52 Z M21.5 42 L42.4 42',
  },
  hat: {
    o: 'M5.5 40 Q14 32 21 33 Q21 20 32 19.5 Q43 20 43 33 Q50 32 58.5 40 Q48 48 32 48 Q16 48 5.5 40 Z',
    d: 'M21 33 Q32 38 43 33 M21.5 29 Q32 33 42.5 29',
  },
  beanie: {
    o: 'M13.5 44 Q12.5 18 32 17 Q51.5 18 50.5 44 L52 52 L12 52 Z',
    d: 'M13.4 44.5 L50.6 44.5 M19 44.5 L18.5 52 M25 44.5 L25 52 M32 44.5 L32 52 M39 44.5 L39 52 M45 44.5 L45.5 52 M28 11.5 Q32 6 36 11.5 Q37 16 32 16.5 Q27 16 28 11.5',
  },
  scarf: {
    o: 'M17 9 Q32 17 47 9 L47.5 21 Q41.5 24.5 40 25 L45.5 54.5 L34 55.5 L30 25.5 Q22 24 16.5 21 Z',
    d: 'M17 15 Q32 23 47.2 15 M35 55.5 L34.5 59.5 M39 55.2 L39.2 59.3 M43 54.8 L43.8 58.8',
  },
  necklace: {
    o: 'M32 38.5 Q37.5 38.5 37.5 44.5 Q37.5 51 32 55 Q26.5 51 26.5 44.5 Q26.5 38.5 32 38.5 Z',
    d: 'M14.5 9 Q16 33 32 38.5 Q48 33 49.5 9 M19 9 Q21 28 32 32.5 Q43 28 45 9',
  },
  belt: {
    o: 'M4 27 L60 27 L60 37 L4 37 Z',
    d: 'M20.5 24 L33.5 24 L33.5 40 L20.5 40 Z M24 32 L34 32 M42 32 L42.1 32 M48 32 L48.1 32 M54 32 L54.1 32',
  },
  sunglasses: {
    o: 'M7.5 27 L28 27 Q28.5 42 18 42 Q7.5 42 7.5 27 Z M36 27 L56.5 27 Q56.5 42 46 42 Q35.5 42 36 27 Z',
    d: 'M28 29.5 Q32 26 36 29.5 M7.5 27 L4 25 M56.5 27 L60 25 M11 31 Q13 29.5 15 31',
  },
  croptop: {
    o: 'M22 12 Q14 14 8 22 Q10 27 14 29.5 L18 27 L18.5 42 Q32 44.5 45.5 42 L46 27 L50 29.5 Q54 27 56 22 Q50 14 42 12 Q38 18 32 18 Q26 18 22 12 Z',
    d: 'M24 13 Q32 20.5 40 13 M18.5 38 Q32 40.5 45.5 38 M9.6 24.6 L14.9 27.9 M54.4 24.6 L49.1 27.9',
  },
  vest: {
    o: 'M21 8 Q16 10 15 14 Q17 22 17.5 28 Q17 42 18 55 Q32 57.5 46 55 Q47 42 46.5 28 Q47 22 49 14 Q48 10 43 8 L32 30 Z',
    d: 'M18.3 50 Q32 52 45.7 50 M15.5 14 Q19.5 20 17.5 28 M48.5 14 Q44.5 20 46.5 28 M23 10 L32 26 L41 10',
  },
  jumpsuit: {
    o: 'M24 5 L27 5 Q29 12 32 12 Q35 12 37 5 L40 5 Q40 14 41 22 Q44 26 44 31 Q47 44 49 58 L37 58.5 Q35 46 32 36 Q29 46 27 58.5 L15 58 Q17 44 20 31 Q20 26 23 22 Q24 14 24 5 Z',
    d: 'M21.5 27 Q32 30 42.5 27 M32 30 L32 36 M25 31 L25.5 35',
  },
  blazer: {
    o: 'M24 7 Q15 9 13.5 11.5 Q9.5 28 8.5 46 L15 47 Q16.5 34 18 25 Q17.5 39 18 53 L46 53 Q46.5 39 46 25 Q47.5 34 49 47 L55.5 46 Q54.5 28 50.5 11.5 Q49 9 40 7 L32 21 Z',
    d: 'M24 7 L29 26 L32 21 L35 26 L40 7 M29 26 L32 34 L32 53 M20 44 L27 44 M37 44 L44 44 M38.5 18 L43 17.5',
    dots: [[34.5, 38]],
  },
  loafers: {
    o: 'M7.5 45 Q9.5 35 21 34.5 L40 36 Q54 36 56.5 44.5 L54.5 48.5 L10 48.5 Q7.5 48 7.5 45 Z',
    d: 'M21 34.5 Q26 40 34 36.5 M22 37.5 L34 39 M27.5 38.2 L27.5 40.8 M7.6 45.5 L56 45.5',
  },
  cap: {
    o: 'M10 40 Q10 20 30 19 Q48 20 49 37 Q56 37 60 40 Q57 44 49 43 L10 43 Z',
    d: 'M30 19 L30 43 M20 22 Q23.5 31 22 43 M49 37 L49 43 M28.5 17.5 L31.5 17.5',
  },
  earrings: {
    o: 'M20 30 Q25 30 25 37 Q25 44 20 48 Q15 44 15 37 Q15 30 20 30 Z M44 30 Q49 30 49 37 Q49 44 44 48 Q39 44 39 37 Q39 30 44 30 Z',
    d: 'M20 30 L20 22 Q20 16 24 16 Q27 17 26 21 M44 30 L44 22 Q44 16 48 16 Q51 17 50 21 M17.5 35 Q18.5 33 20 33 M41.5 35 Q42.5 33 44 33',
  },
  bracelet: {
    o: 'M32 20 Q52 20 52 32 Q52 44 32 44 Q12 44 12 32 Q12 20 32 20 Z M32 25 Q18 25 18 32 Q18 39 32 39 Q46 39 46 32 Q46 25 32 25 Z',
    d: 'M32 44 L32 48 M23 43 L22 47 M41 43 L42 47',
    dots: [[32, 50], [21.8, 48.6], [42.2, 48.6]],
  },
  bow: {
    o: 'M32 30 Q22 17 12 21 Q7.5 30 12 39 Q22 43 32 32 Q42 43 52 39 Q56.5 30 52 21 Q42 17 32 30 Z',
    d: 'M28 27.5 Q32 25.5 36 27.5 L36 34 Q32 36 28 34 Z M30 34 L23 50 M34 34 L41 50 M15 25 Q20 25 25 29 M49 25 Q44 25 39 29',
  },
};

export const ICON_KINDS = Object.keys(SHAPES);

// Fabric patterns an item can have (read from its name, or picked in the editor).
export const PATTERNS = [
  { id: 'plain', label: 'Plain' }, { id: 'stripes', label: 'Stripes' }, { id: 'floral', label: 'Floral' },
  { id: 'plaid', label: 'Plaid' }, { id: 'dots', label: 'Dots' }, { id: 'knit', label: 'Knit' },
  { id: 'denim', label: 'Denim' }, { id: 'leather', label: 'Leather' }, { id: 'satin', label: 'Satin' },
];

// Colours for an icon: the fill is the item colour, the outline a soft, slightly deeper shade of it
// (thin, like a fashion sketch), detail lines lighter on dark clothes.
export function iconColours(hex) {
  const fill = hex || '#f0a3b6';
  const lum = luminance(fill);
  const line = lum < 0.28 ? mix(fill, '#000000', 0.45) : mix(fill, '#4b2b2f', 0.5);
  const detail = lum < 0.28 ? mix(fill, '#ffffff', 0.4) : mix(fill, '#4b2b2f', 0.38);
  return { fill, line, detail };
}

// A second colour that suits the pattern when none is given.
export function defaultColour2(pattern, fill) {
  const light = luminance(fill) > 0.62;
  switch (pattern) {
    case 'stripes': return light ? '#2c3a5a' : '#fbf7f1';
    case 'dots': return light ? '#3a2a2e' : '#fbf7f1';
    case 'floral': return light ? '#d9607e' : '#f6c9d3';
    case 'plaid': return mix(fill, '#2a1a1c', 0.45);
    default: return mix(fill, '#ffffff', 0.5);
  }
}

let uid = 0;

function patternDef(id, pattern, fill, c2) {
  const p = (w, h, body, extra = '') => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${extra}>${body}</pattern>`;
  switch (pattern) {
    case 'stripes': return p(6, 6, `<rect width="6" height="2.6" fill="${c2}"/>`);
    case 'dots': return p(7, 7, `<circle cx="2" cy="2" r="1.15" fill="${c2}"/><circle cx="5.5" cy="5.5" r="1.15" fill="${c2}"/>`);
    case 'plaid': return p(10, 10, `<rect width="3.2" height="10" fill="${c2}" opacity=".35"/><rect width="10" height="3.2" fill="${c2}" opacity=".35"/><path d="M6.6 0V10M0 6.6H10" stroke="${c2}" stroke-width=".5" opacity=".6"/>`);
    case 'floral': return p(14, 14, `<g fill="${c2}"><circle cx="3" cy="2.2" r="1.1"/><circle cx="4.4" cy="3.3" r="1.1"/><circle cx="3.8" cy="4.9" r="1.1"/><circle cx="2.2" cy="4.9" r="1.1"/><circle cx="1.6" cy="3.3" r="1.1"/></g><circle cx="3" cy="3.6" r=".7" fill="#f2d48a"/><path d="M10 10q1.6-1.6 3 0q-1.4 1.6-3 0Z" fill="#9db08a" opacity=".8"/><circle cx="10.5" cy="7" r=".8" fill="${c2}" opacity=".7"/>`);
    case 'knit': return p(4, 4.6, `<path d="M0 0.6L2 3.6L4 0.6" fill="none" stroke="${mix(fill, '#3a2226', 0.35)}" stroke-width=".55" opacity=".55"/>`);
    case 'denim': return p(3, 3, `<path d="M0 3L3 0" stroke="#ffffff" stroke-width=".5" opacity=".22"/>`);
    default: return '';
  }
}

// item-ish: { pattern, colour2 }. Every call gets its own ids, so many icons can share a page.
export function iconSVG(kind, colour, { size = 64, title = '', pattern = 'plain', colour2 = null } = {}) {
  const s = SHAPES[kind] || SHAPES.tshirt;
  const hex = colour?.startsWith?.('#') ? colour : paletteById(colour)?.hex || colour;
  const { fill, line, detail } = iconColours(hex);
  const n = `cb${++uid}`;
  const pat = PATTERNS.some((x) => x.id === pattern) ? pattern : 'plain';
  const c2 = colour2 || defaultColour2(pat, fill);
  const pdef = patternDef(`${n}p`, pat, fill, c2);
  const shine = pat === 'leather' || pat === 'satin';
  const dots = (s.dots || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${detail}"/>`).join('');
  const detailStroke = pat === 'denim'
    ? `<path d="${s.d}" fill="none" stroke="#d9a05b" stroke-width=".9" stroke-dasharray="1.4 1.1" opacity=".9"/>`
    : `<path d="${s.d}" fill="none" stroke="${detail}" stroke-width="1.05" opacity=".75"/>`;
  return `<svg class="cb-icon" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${title}">` +
    `<defs><clipPath id="${n}c"><path d="${s.o}"/></clipPath>` +
    `<linearGradient id="${n}g" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="${shine ? 0.5 : 0.26}"/><stop offset="${shine ? 0.3 : 0.45}" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#2a1416" stop-opacity="${shine ? 0.3 : 0.2}"/></linearGradient>${pdef}</defs>` +
    `<g stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${s.o}" fill="${fill}"/>` +
    `<g clip-path="url(#${n}c)">` +
    (pdef ? `<rect width="64" height="64" fill="url(#${n}p)"/>` : '') +
    `<rect width="64" height="64" fill="url(#${n}g)"/>` +
    (shine ? `<path d="M20 14 Q26 30 22 52" stroke="#ffffff" stroke-width="3" opacity=".25" fill="none"/>` : '') +
    `<path d="${s.o}" fill="none" stroke="#2a1416" stroke-opacity=".1" stroke-width="5"/></g>` +
    detailStroke + dots +
    `<path d="${s.o}" fill="none" stroke="${line}" stroke-width="1.35"/></g></svg>`;
}
