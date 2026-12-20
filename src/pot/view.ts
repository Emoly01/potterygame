/**
 * Camera and stage layout.
 *
 * The camera looks at the pot almost front-on, tipped down by TILT so the lip
 * reads as an opening and bands curve around the body. Set TILT to 0 for the
 * strictly front-on view from the spec; the texture mapping is identical.
 *
 * World axes: x right, y up the pot's axis (foot at y = 0), z toward the viewer.
 * Projection is orthographic: screenX = x, screenY (up) = y·cos(tilt) − z·sin(tilt).
 */
export const TILT = (12 * Math.PI) / 180;
export const COS_T = Math.cos(TILT);
export const SIN_T = Math.sin(TILT);

/** Wheel head radius, in world units. */
export const WHEEL_R = 172;
export const WHEEL_THICKNESS = 12;

/** The part of the world the stage always keeps in view (screen-space, y up). */
export const VIEW = { left: -200, right: 200, bottom: -68, top: 398 };

/** Gentle idle spin, in turns per second. Negative so the front face moves right. */
export const IDLE_SPIN = -0.055;

export interface StageLayout {
  /** CSS px per world unit. */
  scale: number;
  /** CSS px position of world (0, 0). */
  originX: number;
  originY: number;
}

export function computeLayout(cssW: number, cssH: number): StageLayout {
  const w = VIEW.right - VIEW.left;
  const h = VIEW.top - VIEW.bottom;
  const scale = Math.min(cssW / w, cssH / h);
  const originX = cssW / 2 - ((VIEW.left + VIEW.right) / 2) * scale;
  const originY = cssH / 2 + ((VIEW.top + VIEW.bottom) / 2) * scale;
  return { scale, originX, originY };
}

/** World point on the pot's silhouette plane (z = 0) to CSS px. */
export function toScreen(l: StageLayout, x: number, y: number, z = 0): { x: number; y: number } {
  return { x: l.originX + x * l.scale, y: l.originY - (y * COS_T - z * SIN_T) * l.scale };
}
