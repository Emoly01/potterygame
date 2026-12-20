# Kiln & Crow

A cozy browser pottery game: throw, glaze, fire, reveal, shelve. See [docs/SPEC.md](docs/SPEC.md).

**Status: Milestone 2 (glazing).** Throw and Glaze work; Fire, Reveal and Shelf are next.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # profile, layer map and history tests
npm run build    # typecheck + production build (Vercel picks this up as a Vite app)
```

## Layout

- `src/pot/profile.ts`: profile type, clamps, editing, Catmull-Rom sampling
- `src/pot/presets.ts`: Bowl, Mug, Vase, Jar, Bud vase
- `src/pot/texture.ts`: the unwrapped (u, v) surface texture (`SurfaceTexture`) and bare clay; `?testpattern` throws on a debug grid
- `src/pot/geometry.ts`: per-pixel geometry buffer for a shape (rebuilt only when the shape changes)
- `src/pot/render.ts`: per-frame pass: rotation → texture lookup → shading
- `src/pot/view.ts`: camera tilt, stage layout, idle spin
- `src/components/PotStage.tsx`: canvas, wheel, handles, pointer input (mouse, touch and stylus)
- `src/components/stageDraw.ts`: wheel, rim, handles, dip-line preview, banding brush
- `src/glaze/glazes.ts`: the raw glazes (data; M3 adds fired results)
- `src/glaze/decorations.ts`: dip / band / stamp actions in (u, v) space, with their seeded edges
- `src/glaze/layers.ts`: `LayerMap`, which glaze is on top and which is under it at every texel (what M3 fires)
- `src/glaze/stamps.ts`: stamp shapes (one drawing for both mask and icon)
- `src/glaze/surface.ts`: `GlazeSurface`, which turns decorations into the chalky raw textures, inside and out
- `src/state/potReducer.ts`: app state, with decoration history (undo, redo, undoable clear)
