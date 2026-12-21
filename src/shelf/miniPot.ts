import { drawRim } from '../components/stageDraw';
import type { FiredTextures } from '../kiln/kiln';
import { buildPotGeometry, type PotGeometry } from '../pot/geometry';
import { sampleProfile, type Profile, type SampledProfile } from '../pot/profile';
import { composePot } from '../pot/render';
import { applyRings, type Rings } from '../pot/rings';
import { SIN_T, type StageLayout } from '../pot/view';

/**
 * Draws one pot small, for the shelf: same geometry and shading as the wheel, no
 * wheel. Its pixel buffers are only held while it is being drawn often (spinning);
 * call release() when it stops, so a long shelf doesn't hold a buffer per pot.
 */
export class MiniPot {
  private readonly sampled: SampledProfile;
  private geo: PotGeometry | null = null;
  private buf: HTMLCanvasElement | null = null;
  private image: ImageData | null = null;

  constructor(
    private readonly profile: Profile,
    private readonly rings: Rings,
  ) {
    this.sampled = sampleProfile(profile, 1);
  }

  get footRadius(): number {
    return this.sampled.rs[0];
  }

  /**
   * Paints the pot standing at (cx, baseY) in CSS px, at `scale` CSS px per world unit.
   * The canvas transform should already map CSS px to device px (dpr).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    tex: FiredTextures,
    o: { cx: number; baseY: number; scale: number; dpr: number; rotation: number; time: number; steady?: boolean },
  ): void {
    const bufScale = o.scale * Math.min(2, Math.max(1, o.dpr));
    if (!this.geo || Math.abs(this.geo.scale - bufScale) > 0.001) {
      const thrown = applyRings(sampleProfile(this.profile, Math.max(0.5, 1.3 / bufScale)), this.rings, bufScale);
      this.geo = buildPotGeometry(thrown, bufScale);
      this.buf ??= document.createElement('canvas');
      this.buf.width = this.geo.width;
      this.buf.height = this.geo.height;
      this.image = new ImageData(this.geo.width, this.geo.height);
    }
    const geo = this.geo;
    composePot(geo, tex.outer, tex.inner, this.image!, { rotation: o.rotation, time: o.time, steady: o.steady });
    this.buf!.getContext('2d')!.putImageData(this.image!, 0, 0);

    const l: StageLayout = { scale: o.scale, originX: o.cx, originY: o.baseY };
    // Contact shadow on the plank.
    const r0 = this.sampled.rs[0] * o.scale;
    ctx.save();
    ctx.translate(o.cx, o.baseY);
    ctx.scale(1, 0.28);
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, r0 * 1.5);
    sh.addColorStop(0, 'rgba(10, 4, 2, 0.6)');
    sh.addColorStop(1, 'rgba(10, 4, 2, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, r0 * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      this.buf!,
      o.cx + geo.left * o.scale,
      o.baseY - geo.top * o.scale,
      (geo.width / geo.scale) * o.scale,
      (geo.height / geo.scale) * o.scale,
    );
    drawRim(ctx, l, this.sampled);
  }

  /** World height of the pot, lip ellipse included. */
  get visualHeight(): number {
    const s = this.sampled;
    return s.height + s.rs[s.rs.length - 1] * SIN_T + s.rs[0] * SIN_T;
  }

  release(): void {
    this.geo = null;
    this.image = null;
    if (this.buf) this.buf.width = this.buf.height = 0;
    this.buf = null;
  }
}
