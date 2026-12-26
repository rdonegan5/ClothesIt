# Design spec: ClothesIt

The look the user chose, written down so every change keeps it. The headings match the steps of the
Design Direction guide (Cortex knowledge topic "design"). Taste goes into **Never** and **Liked** first.

## Brief
- **Who and where:** one young woman getting dressed in the morning, iPhone in one hand, standing at her closet or mirror. It runs as a Home Screen app. Sometimes she's on a PC, sorting the closet.
- **The job:** decide what to wear today, from her own clothes.
- **Voice:** cozy. **Material:** a sewing room: stitched seams, fabric swatches, a gingham board, pins and thread. The clothes are drawn like a sewing-pattern envelope: a pastel fill with a darker outline of the same colour.
- **References:**
  - *Vintage sewing-pattern envelopes* (Simplicity, Butterick): drawn garments with a soft fill and an outline, and italic serif titles.
  - *A haberdashery swatch card*: stitched edges, pinked fabric, small woven labels. This is where the dashed seams and the gingham board come from.
  - *The item icons in a cozy life sim* (the inventory of a game like Animal Crossing): every small picture is drawn in one hand, and the buttons are soft and pressable. We take the consistency only, never the look.
- **Never:** a SaaS dashboard, a sterile minimal app, a kids' game, or emoji standing in for drawings.

## Type
- **Display:** a serif italic (system stack for now: Iowan Old Style → Palatino → Georgia), weight 600. It's used for page titles, sheet titles, section labels and empty-state lines, because it sounds like a pattern envelope, not an app template.
- **Text:** a rounded sans (ui-rounded → SF Pro Rounded → Nunito → Segoe UI), weights 500 / 700.
- **Scale:** 12 · 14 · 16 · 20 · 24 · 32 px. Page title 32, sheet title 24, section label 16 (serif italic), body 16, chips and buttons 14–16, captions 12. No half pixels.
- **Not yet:** the two faces should be self-hosted so the iPhone and PC match (Design Direction decision, 2026-12-24). Until then the stacks above stay. Surfaces touched in a round move onto the scale; the rest follows.

## Colour
- **Paper and ink:** paper `#f8efe5`, paper-2 `#f2e4d5`, card `#fffaf5`, card-2 `#fdf3ec`, line `#ecd9cb`, ink `#4c3236`, ink-soft `#7d5f60` (darkened from `#8d6f6f` for AA on card and paper).
- **Pinks:** blush `#fbe3e6`, pink `#f4b3c0`, rose `#e47b92`, red `#c9384f`, berry `#9e2a40`.
- **Accent:** the rose → berry pair. Filled rose is only for the main action on a screen (Wear this, Add to closet, the + button) and for what's selected (a pressed chip, the current tab). Titles and section labels stay berry serif italic: that was kept on purpose (see Never, v1).
- **Glyph palette:** blush `#f4b3c0`, petal `#f6c1cb`, butter `#f7d27a`, peach `#f5c09c`, sage `#b8c4a0`, sky `#bcd6ee`, lilac `#cdbde6`, cream `#fbf3e4`, tan `#e2c39c`. The outline is always the same hue, darker (`iconColours()` in icons.js). Chips stay neutral, and only the little drawing carries colour. That keeps the tags from turning into rainbow chips.
- **Wardrobe style (dark):** walnut `#1f1611` / `#2d2119`, oak shelves behind clothes, brass `#d8b670 → #b58f4d` for the main action. It uses the same glyphs; the ink-tone ones take the brass or cream text colour.

## Layout
- **Spacing:** 4 · 8 · 12 · 16 · 24 · 32 · 48. Tight inside a group (4–8), looser between groups (16–24).
- **Phone:** three screens side by side (Today, Closet, Looks), swiped or picked from the tab shelf. Content is 16 px from the edge, the closet is a 3-column grid, and sheets slide up full height.
- **PC (from 1080 px):** the left sidebar (brand, tabs, filter panel, Settings), one screen beside it, and an auto-fill closet grid.
- **Density:** Today is airy, with one outfit and one main action. The Closet is dense: the clothes start high on the screen with one line of notice at most.
- **Today's order:** the occasion row (six equal cells in ONE row, icon over a short word), then the outfit, the why line, what's missing with its fix, Another / Wear this, then the quiet steering (3 choices, Start from one piece). On a phone, Another / Wear this must sit above the tab bar at 375×667, 390×844 and 430×932: the board shrinks on short screens, nothing else moves (`npm run smoke` checks it).

## Components
- **Radii by role:** chip 10, button 12, tile/frame 14, card 16, sheet 20, pill 999.
- **Buttons:** one primary (filled rose, white text, white ink glyph) per screen. The rest are paper buttons with a soft edge, or ghost text buttons. Pressing one sinks it (translateY / scale 0.97).
- **Chips:** three kinds, drawn three ways. A **filter or tag chip** is paper with an optional glyph and turns blush with a rose border when pressed. A **steering chip** (Cozy, with the x glyph) is blush with a remove mark. A **status badge** on a frame ("in the wash", "Filed right?") is small, has no edge, and sits on the picture.
- **Section labels:** berry serif italic at 16 with a small line sprig in front. They replace the uppercase, letter-spaced eyebrow capitals.
- **Glyphs (src/glyphs.js):** one hand-drawn set on a 24 grid with a 1.5 stroke, round caps and joins, and slightly uneven curves. Each one is a pastel fill with a same-hue outline, like the garments, and has at most one or two detail lines. It has three tones:
  - *colour*: its own pastel hue, for tags, vibes, weather, status and empty states.
  - *ink*: a wash of `currentColor` with a `currentColor` outline, for actions inside buttons, so a glyph follows its button's text colour (white on the primary button, brass text in Wardrobe).
  - *outline*: the outline alone, for a state that is off (the favourite blossom on a piece that isn't one).
  - The set: sun, suncloud, cloud, raincloud, fog, storm, snowflake, umbrella, leaf, tulip, scarf, daisy, mug, bow, pearls, sneaker, briefcase, letter, balloon, blossom, basket, hanger, another, x, pin, pen, scissors, find, place, camera, photo, link, paste, share, plus, minus, bag, dots, move, heart, flip, filter, swatch, three, one, tee, tag, book, gear. 49 in all; `test/glyphs.test.js` checks every tag, weather code and bucket has one.
  - In markup, `<i data-g="name" data-tone="ink|colour|both" data-size="24">` is swapped for the glyph when the app starts (index.html can't import JS).
- **Occasion chips:** Casual · Work · Date night · Party · Gym · Lounge (src/catalog.js OCCASION_TAGS). On Today they're one even row ("Date" for short) and a filter: the pressed one decides which pieces may appear at all; none pressed means any occasion, and tapping the pressed one again goes back to that. On a piece they're "Wear it for": a guessed set shows pressed with a dashed edge and "our guess: tap to change"; one tap makes it yours. Styles (Cozy, Cute, Chic) are a separate row and never steer Today.
- **Swap sheet:** tapping a piece on the outfit opens "Swap the shoes": a list, best match first, each with why ("You tagged it party"). Never a random swap you can't predict.
- **No-dead-end states:** nothing for an occasion → one serif line, "Tag pieces for party" (primary), "or show any occasion". A missing slot → the red line plus "Tag shoes for party", which opens a one-tap tagging grid.
- **Text boxes:** only where a person must type words nobody can guess: a piece's name, a wish's name or link, the feedback message. Everything else is a chip, a tap or a made-up default (look names, saved-filter names, the picture search words).
- **Feedback:** the app's own sheet (kind chips, one text box, Send), opened only from Settings → Send feedback. Nothing about feedback on the screens themselves.
- **Closet type row:** Filter first, then the type chips scrolling out to the screen edge with a soft fade; every control in the row is 44 px tall.
- **Favourite:** a blossom. A full-colour blossom when on, an outline blossom when off. The blossom marks favourites only: no flowers on random cards or on the item picture.
- **Closet tile:** the garment on its frame, the name, then a line that says something new: "Worn on Tue", "Worn 6× · Tue", "Worn 2× · Dec 13" or "Not worn yet" (`wornLine()` in calendar.js, 17 characters at most), after a colour dot. The type isn't repeated.
- **Notices:** one dashed note at most above the closet ("This is a sample closet, just for trying. Start yours"). Problems with one piece go on that piece ("Filed right?" on its frame).
- **States:** pressed (sinks), focus ring (3 px blush), disabled (40% and flat), empty (one serif line, one action, the garland), long names (ellipsis on tiles, wrapping in sheets).

## Copy
- Buttons are specific verbs: Wear this, Another, Add to closet, Start from one piece, Save a backup. Sentence case.
- The user's words: piece, closet, look, vibe, in the wash, sample closet.
- No emoji or text glyphs (✓ ↻ ✕ ★ ✎ ＋ ⬆︎) in labels or toasts. A drawing goes where a picture helps; otherwise the words do the work.
- Banned: "Get started", "Oops", "Seamlessly", "Elevate your style", "AI-powered", sparkles next to anything automatic.

## Motion
- Press 80 ms, fade 150–250 ms, a sheet slides up in 320 ms on `cubic-bezier(.2,.9,.25,1)`.
- The signature motion: the outfit pieces settle onto the board with a small rotation.
- `prefers-reduced-motion`: animations and transitions off.

## Platform
- An iOS PWA first: safe areas (`env(safe-area-inset-*)`), 16 px inputs (no zoom), no hover-only actions, and tap targets of 44 px or more. Sheets size to the visual viewport, so the keyboard doesn't hide them.
- PC: the sidebar layout from 1080 px; hover tints are allowed as extras.

## Never
- **2026-12-26, the outfit picker (user complaint, from a real morning):** "She chose Party and it showed business-casual items. What's the point of a filter if not to filter?" Never treat a picked occasion as a nudge in a score: it's a filter. Never let a sort be random or unexplained. Never fill a gap with something off-occasion; say what's missing and offer the fix.
- **2026-12-26, text boxes:** never a text box for something the app can guess or offer as taps (search over a small closet, tags, notes, prices, look names, filter names, town search). Never a browser prompt().
- **2026-12-26, the feedback tab:** never a fixed floating button over content or over the tab bar, in a foreign font and colour.
- **2026-12-26, the first fix broke the layout (user: "You just took our previously nice ui, and destroyed it"):** a wrapping chip block (7 chips in three uneven rows) pushed Another / Wear this under the tab bar; the closet's type chips were cut off against the Filter button at a different height; a feedback link and a sidebar line added clutter. Never add a row to Today without checking the phone sizes above; never let chips wrap into uneven lines; never squash a scroll row against a button; feedback stays in Settings.
- **2026-12-24, mock v1 "sewing room" (rejected):** neutral line icons, ink-only labels, fewer florals. The user's words: "more generic and AI generated, less like a cozy app made for women." Fix tells by swapping in hand-drawn cozy pieces, never by stripping warmth. (Design Direction tell: *stripping the warmth*.)
- Emoji as icons (3D glossy emoji next to the drawn garments).
- Text glyphs as icons (↻ ✓ ✕ ★ ✎ ＋ ⬆︎ ⬇︎).
- Uppercase, letter-spaced pink eyebrow labels.
- Flowers scattered on random cards (they mean favourite now).
- Stacked banners above the clothes.
- A sparkle or magic-wand icon for "Change vibe" or anything automatic.

## Liked
- **2026-12-24, mock v2 A "same look, own drawings":** keep the pink, cream, soft 3D-edge buttons, florals and serif italic titles, and swap only the generic pieces for drawings in the garments' style. `D:\Cortex Data\attachments\clothesit-audit\mock-v2-a.png`. (Decision note_ab1158b04bc6.)
- Earlier: the cozy look for younger women (beige, pink → red, soft and airy). Also the hand-drawn garments with their fabric patterns, the stitched dashed frame and the gingham board, the why-line, and the specific verbs.
- Not picked this round, so neither liked nor never: v2 B "sewing box" (hang tags, gingham tiles, a ribbon notice).

## Review
Step 10 runs before every UI push. The result goes into the push's tests line, and a before/after goes to Showcase.

- **2026-12-26, the picker, text boxes and feedback (girlfriend's complaints).** Shots in `clothesit-audit/2026-12-26/before/` and `after/` (`node scripts/review-shots.mjs <folder>`, with the real-looking test closet from `test/fixtures/closet.js`).
  - **What made the old picker bad:** the occasion hid behind "Change vibe" in a sheet; once picked it only multiplied a score (a tagged piece ×1.4, an untagged one ×0.8), so untagged pieces still came, and the "dressed-up level" for Party (smart to dressy) made blazers, trousers and loafers the *best* fit. Almost nothing was tagged (only hoodies and sweatpants got moods automatically), so Party and Date night gave the same outfits. Tapping a piece swapped it at random. Reproduced: 200 Party outfits held 816 off-occasion pieces (`node scripts/occasion-report.mjs`).
  - **What the new one fixes:** occasion first, on screen; a hard filter shared by Today, Another, 3 choices, swapping and the closet filter (catalog.js `forOccasion`); a guess for untagged pieces from name words then kind, shown as a guess and fixed in one tap; the why line opens with "Every piece is one for a party"; the swap list is best first in a stable order; empty and missing states say what's missing and offer "Tag shoes for party". Now 0 off-occasion pieces for every occasion, and `test/occasion.test.js` fails if a Party pick can hold a non-Party piece.
  - **Text boxes removed (13 of 17, plus two prompt()s and the feedback dropdown):** closet search (→ type chips), shop-link box in Add (→ one "Paste a shop link" tap), "Add a tag" box and Notes on a piece (→ occasion and style chips; old notes shown), the picture search box (→ word chips), town search (→ "Use where I am" and the weather chips), the pick-sheet search, the look-name title box (→ named for you: "Party · Sat 26 Dec"), the diary and log note boxes, the wish link / price / note boxes, the two prompt()s for saved filters (→ named from the picks), and the feedback kind dropdown (→ chips). Kept: a piece's name, the wishlist's add box (a name or a link), the wish's name, and the feedback message.
  - **Feedback:** the Worker accepts posts (HTTP 200 `{"ok":true,"id":…}`) from the live site's old tab and from curl. The old tab sat fixed over the Looks tab in system fonts; now it's the app's own sheet, in its tokens in both styles, with nothing floating.
  - **Kept, with why:** Settings → Outfit rules still uses three dropdowns (they aren't text boxes and it's an advanced sheet). The rose primary is still 3.7:1 with white text (the user's call, as before).

- **2026-12-24, S3 (glyphs, weather pill, closet, item sheet, vibe, add flow).** Shots in `clothesit-audit/after-s3/` (390 px, 375 and 430 in `w375/` and `w430/`, Wardrobe as `w*`, PC as `pc*`); before in `clothesit-audit/before/`.
  - **Tells fixed:** every emoji and text glyph (now the glyph set); uppercase eyebrows (now serif sprig labels); flowers on item pictures (now only the favourite blossom); the stacked sample and misfiled banners (now one dashed note and a "Filed right?" badge on the piece); "Worn once · ye…" cut off on tiles (now short lines); the weather pill pushed off an empty Today (the date moves under the title on phones); the Closet title clipped at 375 px (the header tightens below 400 px).
  - **Kept, with why:** the sample closet's diary notes keep their emoji ("Brunch with the girls ☕"), because they stand for words a person types in. The sample note wraps to two lines on a phone, which is still one notice. The fonts aren't self-hosted yet (a separate step). The Wardrobe off-blossom is a little strong on oak and could go lighter.
  - **Spec check:** the touched surfaces use only scale sizes (12/14/16/20/24/32), one accent, one icon set, and radii by role.
  - **States:** the empty Today, a sample closet of 24 pieces, long names (ellipsis on tiles), the misfiled piece (also in `npm run smoke`), a piece in the wash, and favourites are covered. 200 pieces and the loading and error states weren't re-shot: those code paths are unchanged.
  - **Copy:** no emoji in toasts; buttons are verbs; sentence case.
  - **Access:** the close x, favourite, "Filed right?" and weather pill now reach 44 px. ink-soft is darkened to 5.5:1 on card and 4.6:1 on paper-2. Still open: white on the rose primary is 3.7:1, below AA for 16 px text. It predates this round and is part of the look the user kept, so it waits for the user's call. The Clothes/Wishlist switch buttons are under 44 px tall (unchanged). "Filed right?" is a tap shortcut on the tile; a keyboard reaches the same fix through the tile's type picker, and its text is read with the tile. Reduced motion and focus rings are unchanged.
