// Today's weather from Open-Meteo (free, no key, no sign-up), turned into what it means for clothes.
// The fetching lives in the app; building the address and reading the answer are pure and tested.

export function forecastURL(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lon.toFixed(3),
    current: 'temperature_2m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code',
    timezone: 'auto',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

export function geocodeURL(name) {
  const q = new URLSearchParams({ name: String(name || '').trim(), count: '5', language: 'en', format: 'json' });
  return `https://geocoding-api.open-meteo.com/v1/search?${q}`;
}

export function parsePlaces(json) {
  return (json?.results || []).map((r) => ({
    name: [r.name, r.admin1, r.country_code].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

// WMO weather codes → words and a small picture.
export function describeCode(code) {
  if (code === 0) return { label: 'Clear', emoji: '☀️' };
  if (code <= 2) return { label: 'Partly cloudy', emoji: '⛅' };
  if (code === 3) return { label: 'Cloudy', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: 'Foggy', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', emoji: '🌦️' };
  if (code >= 61 && code <= 67) return { label: 'Rain', emoji: '🌧️' };
  if (code >= 71 && code <= 77) return { label: 'Snow', emoji: '❄️' };
  if (code >= 80 && code <= 82) return { label: 'Showers', emoji: '🌦️' };
  if (code === 85 || code === 86) return { label: 'Snow showers', emoji: '🌨️' };
  if (code >= 95) return { label: 'Thunderstorms', emoji: '⛈️' };
  return { label: 'Weather', emoji: '🌤️' };
}

const WET = (code) => (code >= 51 && code <= 67) || (code >= 71 && code <= 86) || code >= 95;

// How warm the day feels for dressing: mostly the afternoon high, some of the morning low.
export const BUCKETS = [
  { id: 'hot', label: 'Hot', min: 24, seasons: ['summer'] },
  { id: 'warm', label: 'Warm', min: 17, seasons: ['summer', 'spring'] },
  { id: 'mild', label: 'Mild', min: 10, seasons: ['spring', 'autumn'] },
  { id: 'cold', label: 'Cold', min: -Infinity, seasons: ['winter', 'autumn'] },
];

export function bucketFor(tempC) {
  return BUCKETS.find((b) => tempC >= b.min) || BUCKETS[BUCKETS.length - 1];
}

// Open-Meteo's answer → { tempC, highC, lowC, rainChance, rain, code, label, emoji, bucket, seasons }.
export function readForecast(json) {
  const d = json?.daily;
  if (!d || !Array.isArray(d.temperature_2m_max)) throw new Error('No forecast in the answer');
  const highC = d.temperature_2m_max[0];
  const lowC = d.temperature_2m_min[0];
  const code = d.weather_code?.[0] ?? json.current?.weather_code ?? 0;
  const rainChance = d.precipitation_probability_max?.[0] ?? 0;
  const feel = (2 * highC + lowC) / 3;
  return weatherFrom({ tempC: json.current?.temperature_2m ?? feel, feelC: feel, highC, lowC, rainChance, code, date: d.time?.[0] || null });
}

// Weather the user picked by hand (no location, or offline).
export function manualWeather(bucketId, rain) {
  const temps = { hot: 28, warm: 20, mild: 13, cold: 4 };
  const t = temps[bucketId] ?? 18;
  return weatherFrom({ tempC: t, feelC: t, highC: t, lowC: t, rainChance: rain ? 80 : 0, code: rain ? 61 : 1, manual: true });
}

function weatherFrom({ tempC, feelC, highC, lowC, rainChance, code, date = null, manual = false }) {
  const rain = rainChance >= 50 || WET(code);
  const bucket = bucketFor(feelC);
  const { label, emoji } = describeCode(code);
  return { tempC, feelC, highC, lowC, rainChance, rain, code, label, emoji, bucket: bucket.id, seasons: bucket.seasons, date, manual };
}

export const toF = (c) => Math.round((c * 9) / 5 + 32);
export const showTemp = (c, unit) => (unit === 'F' ? `${toF(c)}°` : `${Math.round(c)}°`);
