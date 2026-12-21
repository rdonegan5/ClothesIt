import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastURL, geocodeURL, parsePlaces, readForecast, manualWeather, bucketFor, showTemp, describeCode } from '../src/weather.js';

test('Open-Meteo addresses need no key', () => {
  const u = new URL(forecastURL(40.7128, -74.006));
  assert.equal(u.host, 'api.open-meteo.com');
  assert.equal(u.searchParams.get('latitude'), '40.713');
  assert.ok(u.searchParams.get('daily').includes('precipitation_probability_max'));
  assert.ok(!u.search.includes('key'));
  assert.equal(new URL(geocodeURL(' Austin ')).searchParams.get('name'), 'Austin');
});

test('reading a forecast', () => {
  const json = {
    current: { temperature_2m: 12.4, weather_code: 61 },
    daily: { time: ['2026-12-21'], temperature_2m_max: [14], temperature_2m_min: [6], precipitation_probability_max: [70], weather_code: [63] },
  };
  const w = readForecast(json);
  assert.equal(w.bucket, 'mild'); // (2·14 + 6) / 3 ≈ 11.3
  assert.equal(w.rain, true);
  assert.equal(w.label, 'Rain');
  assert.deepEqual(w.seasons, ['spring', 'autumn']);
  assert.equal(w.date, '2026-12-21');
  assert.throws(() => readForecast({}));
});

test('buckets, units and hand-picked weather', () => {
  assert.equal(bucketFor(30).id, 'hot');
  assert.equal(bucketFor(18).id, 'warm');
  assert.equal(bucketFor(-3).id, 'cold');
  assert.equal(showTemp(20, 'F'), '68°');
  assert.equal(showTemp(20.4, 'C'), '20°');
  const m = manualWeather('cold', true);
  assert.equal(m.bucket, 'cold');
  assert.ok(m.rain && m.manual);
  assert.equal(describeCode(0).label, 'Clear');
  assert.deepEqual(parsePlaces({ results: [{ name: 'Paris', admin1: 'Île-de-France', country_code: 'FR', latitude: 48.85, longitude: 2.35 }] }), [{ name: 'Paris, Île-de-France, FR', lat: 48.85, lon: 2.35 }]);
});
