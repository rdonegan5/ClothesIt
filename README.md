# ClothesIt

A cozy closet in your pocket. Snap a photo of a piece of clothing, or just type its name, and tag it
by type, weather and mood. Then ClothesIt makes you an outfit for today's weather and mood.

**Open it:** https://rdonegan5.github.io/ClothesIt/ (on iPhone: Share → Add to Home Screen).
(It used to be called ClothingBook. A closet saved there in the same browser opens here too; a Home Screen
app keeps its own storage, so move that one with Settings → Save a backup, then Restore in the new app.)

- **Add by photo**: kept as taken, crop any time later, and remove the background on the phone if you like.
  Colours are read from the photo. Nothing is uploaded.
- **Add by name**: "pink cardigan" gets a soft hand-drawn pink cardigan.
- **Tags**: type, weather/season, mood/style/occasion, and your own.
- **Outfits**: uses today's weather ([Open-Meteo](https://open-meteo.com/), no key), your mood, colour matching
  and what you wore lately. Shown as a flat-lay (↻ per piece, lock, save) or one by one in swipe mode.
- **Looks**: a lookbook of saved outfits and a diary calendar of what you wore.
- **Wishlist**: with shopping gaps found from your closet.
- **Laundry** toggle keeps a piece out of outfits; **backup** to one file and restore it.

Your data stays on your phone (IndexedDB). On iPhone, add it to the Home Screen (Share → Add to Home Screen):
Safari can clear a site's data if the site isn't opened for 7 days, but not a Home Screen app's.

## Run it

- On the PC: double-click `Start ClothesIt.bat` (needs Node.js). It opens at http://localhost:5183.
  `npm run shortcut` puts an icon on the desktop.
- Sample closet: add `?demo` to the address.
- Tests: `npm test`. Screenshots at iPhone size: `npm run shots` (headless Edge or Chrome).
- Before committing changes to `index.html`, `style.css` or `src/*.js`, run `npm run stamp`
  (cache-busting for GitHub Pages; a test checks it).

Plain JavaScript modules, no build step, no dependencies.

## Licence

GPL-3.0 (see LICENSE). Pictures found with "Find a picture" keep their own Creative Commons licences; the app stores each credit with the item.
