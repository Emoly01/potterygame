# Kiln & Crow

A cozy browser pottery game: throw, glaze, fire, reveal, shelve. See [docs/SPEC.md](docs/SPEC.md).

**Status: Milestone 3 (firing & reveal).** Throw, Glaze, Fire and Reveal work; the Shelf (M4) is next.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # profile, layers, history and kiln tests
npm run build    # typecheck + production build (Vercel picks this up as a Vite app)
```

## Layout

- `src/pot/profile.ts`: profile type, clamps, editing, Catmull-Rom sampling
- `src/pot/presets.ts`: Bowl, Mug, Vase, Jar, Bud vase
- `src/pot/texture.ts`: the unwrapped (u, v) surface texture (`SurfaceTexture`) and bare clay; `?testpattern` throws on a debug grid
- `src/pot/geometry.ts`: per-pixel geometry buffer for a shape (rebuilt only when the shape changes)
- `src/pot/render.ts`: per-frame pass: rotation → texture lookup → shading, gloss, shimmer, glow
- `src/pot/view.ts`: camera tilt, stage layout, idle spin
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
- `src/state/potReducer.ts`: app state, with decoration history (undo, redo, undoable clear)

## Test switches

- `?seed=42`: fire with a fixed seed
- `?kiln=crackle,drips,speckle,pinholes,rare,crow:glow` (or `crow:whispering`, `crow:cold`): force kiln events
- `?testpattern`: throw on a debug grid
