# Kiln & Crow

A cozy browser pottery game: throw, glaze, fire, reveal, shelve. See [docs/SPEC.md](docs/SPEC.md).

**Status: Milestone 1 (wheel & shape).**

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # profile math tests
npm run build    # typecheck + production build (Vercel picks this up as a Vite app)
```

## Layout

- `src/pot/profile.ts`: profile type, clamps, editing, Catmull-Rom sampling
- `src/pot/presets.ts`: Bowl, Mug, Vase, Jar, Bud vase
- `src/pot/texture.ts`: the unwrapped (u, v) surface texture (`SurfaceTexture`), plus placeholder test pattern and bare clay
- `src/pot/geometry.ts`: per-pixel geometry buffer for a shape (rebuilt only when the shape changes)
- `src/pot/render.ts`: per-frame pass: rotation → texture lookup → shading
- `src/pot/view.ts`: camera tilt, stage layout, idle spin
- `src/components/PotStage.tsx`: canvas, wheel, handles, pointer input (mouse, touch and stylus)
