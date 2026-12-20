# Kiln & Crow — Spec v1

A cozy single-player browser game. You're a witch potter: throw a pot on the wheel, decorate it with raw glazes, fire it, and find out what the kiln (and the crow) made of it. Nothing to win and nothing to lose. It's just making things and being surprised.

## Core loop

**Throw → Glaze → Fire → Reveal → Shelf**

Every pot goes through all five steps. A session can be one pot or twenty.

---

## 1. Throw (shape the pot)

- The pot is drawn front-on, standing on a spinning wheel.
- Its shape is a **profile**: 6–8 control points `{ y, r }` (height, radius) from foot to lip. One side is edited and mirrored.
- Drag handles to change the radius at each height. Drag the top handle up or down to make the pot taller or shorter.
- Presets to start from: **Bowl, Mug, Vase, Jar, Bud vase**.
- Clamp the radius (min/max) so the pot always looks like a pot. Smooth the profile with a Catmull-Rom or similar spline.
- The wheel spins gently the whole time (idle animation).

## 2. Glaze (decorate)

Glazes look **chalky and dull when raw**. Their real color only shows after firing. That surprise is the whole point.

### Raw → fired glazes (v1)

| Raw glaze (as painted) | Fired result | Notes |
|---|---|---|
| Ash Blue (dusty grey-blue) | Cobalt Deep | reliable, rich blue |
| Chalk Pink | Copper Red | rare roll: Oxblood |
| Mud | Tenmoku | glossy black-brown, rust where thin |
| Pale Sage | Celadon | translucent jade green |
| Oatmeal | Shino | warm orange with speckles |
| Dusk Lilac | Moonstone | opalescent, shimmers on rotation |
| Soot | Ember | black with glowing orange crackle (signature glaze) |

Keep this as a data file (`glazes.ts`) so new glazes are easy to add.

### Decoration tools (v1)

- **Dip:** choose a glaze, then drag a line on the pot. Everything from the lip down to the line is covered, the way potters dip rim-first. A second dip overlaps the first.
- **Bands:** the pot spins. Press and hold at a height to lay a horizontal stripe all the way around. Brush width has three sizes.
- **Stamps:** pick a shape (moon, star, leaf, eye, spiral, crow foot) and tap to place it on the pot surface. The stamp takes the selected glaze.
- **Rotate:** drag sideways on the pot (outside tool mode) or use the arrows to spin it and decorate the back.
- **Undo / Redo / Clear** for every action.

### Overlaps

Where two glazes overlap, the fired result comes from a **combo table**, for example:
- Cobalt over Tenmoku → *Midnight Oil* (blue-black streaks)
- Ember over Shino → *Bonfire* (orange-black flames)
- Moonstone over anything → that glaze plus a shimmer

Combos not in the table get a blend of the two fired colors with a slight variegation.

## 3. Fire

- Load the pot into the kiln, close the door, and watch the firing: a temperature gauge climbs, the glow through the peephole flickers, and the crow comments. It takes about 4–6 seconds.
- The outcome is decided at firing time with a **seeded RNG**. Store the seed with the pot so the result can be reproduced.
- **Kiln events** (independent rolls, tune later):
  - Crackle (~15%): fine crackle lines over the glaze
  - Drips (~20%): glaze runs down a little at the lower edges of glazed zones
  - Speckle (~15%): iron spots
  - Pinholes (~5%): a small flaw. It's still charming.
  - **The Crow Got In (~3%)**: a cursed variant, such as a faint glow, whispering, or cold to the touch. It has its own visual effect and a special name.

## 4. Reveal

- The kiln door opens with a small dramatic beat and the fired pot spins.
- Generate a **name** from shape, dominant glaze and events, e.g. *"Cursed Cobalt Jar of Mild Regret"* or *"Speckled Shino Mug, Probably Fine"*.
- The **crow** gives a one-line verdict (snarky, occasionally sweet). Keep the lines in a data file and pick by event and glaze.
- Buttons: **Shelve it** or **Smash it** (with a satisfying break animation).

## 5. Shelf

- A gallery of shelved pots: wooden shelves with candlelight, the pots shown small and spinning on hover/tap.
- Tap a pot to see it large, plus its name, date, glazes, events and the crow's line. You can rename it or favorite it.
- Rarity badges for rare outcomes (Oxblood, Crow Got In, rare combos).
- v1 persistence: **localStorage** (no login).

---

## Rendering approach

- **Canvas 2D.** The pot is a surface of revolution drawn front-on, with the camera tipped down 12° so the lip opens up and bands curve round the body (`TILT` in `src/pot/view.ts`; 0 gives a strictly front-on view, and the texture mapping is the same either way).
- Store decorations as an **unwrapped texture**: an offscreen canvas where `u` = angle around the pot (0–1) and `v` = height (0–1). Dips and bands are horizontal regions. Stamps are placed at `(u, v)`.
- To draw the pot, take each screen row `v` and look up the radius `r(v)`. For each pixel `x` in `[-r, r]`, `θ = asin(x / r)`, so `u = (θ / 2π + rotation) mod 1`. Sample the texture there and apply cylinder shading (darker at the edges, a soft highlight). ImageData at around 400×500 is fast enough.
- Keep two textures per pot, **raw** and **fired**, and render whichever applies to the current step.
- Glaze effects (crackle, speckle, drips, shimmer, ember glow) are procedural overlays in the fired texture. Animated ones (shimmer, glow) get a subtle time-based pass.

## Look & feel

- A cozy witch's studio at night: warm candlelight, ember oranges, deep browns, soot black, little touches of moss green.
- A hand-made feel: soft shapes, no harsh flat UI. Use a serif or hand-lettered display font for names and something readable for UI.
- No image assets needed in v1. Everything is CSS, SVG or canvas.

## Tech

- Vite + React + TypeScript
- State: `useReducer` or Zustand (keep it simple)
- Pointer Events everywhere, so mouse, touch and **stylus on tablet** (Galaxy Tab S9 FE) all work. Layout works on desktop and tablet; phone is a bonus.
- Deploy: GitHub → Vercel

## Milestones

1. **M1: Wheel & shape.** App shell, throw screen, profile editing, presets, the pot rendered with shading and rotation.
2. **M2: Glazing.** Raw glaze palette, dip, bands, stamps, overlaps, undo/redo.
3. **M3: Firing & reveal.** Fired glaze mapping, combo table, kiln events, seeded RNG, kiln animation, reveal screen, names and crow lines.
4. **M4: Shelf.** Gallery, persistence, rename/favorite/smash, rarity badges.

## Backlog (v2+)

- Freehand brush painting
- Sgraffito (scratch through glaze)
- Charms: rare ingredients (crow feather, moon dust, tear salt…) that change kiln odds or effects
- Sound: wheel hum, kiln roar, ceramic clink, crow caws
- Export a pot as PNG
- Optional sync and login (Firebase), maybe a Hearth module
