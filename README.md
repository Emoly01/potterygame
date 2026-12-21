# Kiln & Crow

A cozy browser pottery game: throw, glaze, fire, reveal, shelve. See [docs/SPEC.md](docs/SPEC.md).

**Status: Milestone 4 (shelf). The v1 loop is complete:** throw, glaze, fire, reveal, and keep (or smash) what comes out.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # profile, layers, history, kiln and shelf tests
npm run build    # typecheck + production build (Vercel picks this up as a Vite app)
```

## Layout

- `src/pot/profile.ts`: profile type, clamps, editing, Catmull-Rom sampling
- `src/pot/presets.ts`: Bowl, Mug, Vase, Jar, Bud vase
- `src/pot/texture.ts`: the unwrapped (u, v) surface texture (`SurfaceTexture`) and bare clay; `?testpattern` throws on a debug grid
- `src/pot/geometry.ts`: per-pixel geometry buffer for a shape (rebuilt only when the shape changes)
- `src/pot/render.ts`: per-frame pass: rotation → texture lookup → shading, gloss, shimmer, glow
- `src/pot/view.ts`: camera tilt, stage layout, idle spin
- `src/pot/rings.ts`: throwing rings: the pedal's speed while you shape sets how deep the ridges are (part of the shape, so they survive glaze and kiln)
- `src/components/WheelPedal.tsx`: the wheel's foot pedal
- `src/components/PotStage.tsx`: canvas, wheel, handles, pointer input (mouse, touch and stylus)
- `src/components/stageDraw.ts`: wheel, rim, handles, dip-line preview, banding brush
- `src/glaze/glazes.ts`: the glazes as data, raw and fired
- `src/glaze/decorations.ts`: dip / band / stamp actions in (u, v) space, with their seeded edges
- `src/glaze/layers.ts`: `LayerMap`, which glaze is on top and which is under it at every texel (what the kiln fires)
- `src/glaze/stamps.ts`: stamp shapes (one drawing for both mask and icon)
- `src/glaze/surface.ts`: `GlazeSurface`, which turns decorations into the chalky raw textures, inside and out
- `src/lib/random.ts`: seeded RNG (every firing is reproducible from its seed)
- `src/kiln/combos.ts`: what happens where one glaze goes over another
- `src/kiln/events.ts`: kiln event odds, the crow, and the roll
- `src/kiln/fire.ts`: the firing itself, layers → fired texture (sliced so the kiln animation stays smooth)
- `src/kiln/noise.ts`: tiling value noise, fBm and crackle cells
- `src/kiln/names.ts`, `src/kiln/crow.ts`: pot names and the crow's lines
- `src/kiln/result.ts`, `src/kiln/kiln.ts`: what came out, and running a firing
- `src/screens/FireStep.tsx`, `src/screens/RevealPanel.tsx`: the kiln and the reveal
- `src/shelf/storage.ts`: the shelf in localStorage (recipes only, validated on load)
- `src/shelf/library.ts`: fired looks for shelved pots: an IndexedDB thumbnail cache, re-firing from the recipe when it's missing
- `src/shelf/thumbs.ts`: shrinking a fired texture for the shelf
- `src/shelf/miniPot.ts`, `src/shelf/ShelfPot.tsx`: one small pot on a plank
- `src/shelf/ShelfScreen.tsx`, `src/shelf/ShelfDetail.tsx`: the shelf room, and one pot up close (rename, favorite, smash)
- `src/state/potReducer.ts`: app state, with decoration history (undo, redo, undoable clear) and the shelf

## Test switches

- `?seed=42`: fire with a fixed seed
- `?kiln=crackle,drips,speckle,pinholes,rare,crow:glow` (or `crow:whispering`, `crow:cold`): force kiln events
- `?testpattern`: throw on a debug grid

## How the shelf is saved

A fired texture is about 8 MB and takes a second or two to bake, so the shelf doesn't store pictures.
localStorage (`kiln-and-crow/shelf`) holds each pot's recipe: shape, decorations and the kiln result,
including the exact roll. Firing is deterministic, so that's enough to bake the same pot again.
Quarter-size thumbnails are cached in IndexedDB; if they're lost, the shelf re-fires those pots in the
background. Opening a pot re-fires it at full size. If you change how firing looks, bump `FIRE_VERSION`
in `src/kiln/fire.ts` so old thumbnails get re-baked.
