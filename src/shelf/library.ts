import { INNER_H, INNER_W } from '../glaze/surface';
import { FIRE_VERSION } from '../kiln/fire';
import { fromTexture, refire, toTexture, type FiredTextures, type Recipe, type TexBuffers } from '../kiln/kiln';
import { CLAY_INNER, SurfaceTexture, fillBareClay } from '../pot/texture';
import { THUMB_FACTOR, makeThumb, type Thumb } from './thumbs';

/**
 * Fired looks for shelved pots.
 *
 * localStorage only holds recipes, and a full firing is 1–2 s of work and ~8 MB of
 * pixels, so the shelf keeps a quarter-size thumbnail of each pot in IndexedDB.
 * If a thumbnail is missing (a new browser, cleared site data, or FIRE_VERSION
 * changed), the pot is fired again from its recipe, one at a time, in slices.
 * Opening a pot fires it again at full size; the last couple are kept in memory.
 */

interface Pot extends Recipe {
  id: string;
}

const thumbs = new Map<string, FiredTextures>();
const loading = new Map<string, Promise<FiredTextures>>();
const full = new Map<string, FiredTextures>();
const FULL_KEEP = 2;

const key = (id: string) => `v${FIRE_VERSION}:${id}`;

// ---- IndexedDB (a cache: every failure just means "fire it again") ----

const DB_NAME = 'kiln-and-crow';
const STORE = 'thumbs';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => {
          resolve(req.result);
          pruneStale(req.result);
        };
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function request<T>(make: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T | undefined> {
  return db().then(
    (d) =>
      new Promise<T | undefined>((resolve) => {
        if (!d) return resolve(undefined);
        try {
          const req = make(d.transaction(STORE, mode).objectStore(STORE));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

/** Thumbnails from an older firing version will never be read again. */
function pruneStale(d: IDBDatabase): void {
  try {
    const req = d.transaction(STORE, 'readwrite').objectStore(STORE).openCursor();
    const prefix = key('');
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      if (!String(c.key).startsWith(prefix)) c.delete();
      c.continue();
    };
  } catch {
    /* only tidying */
  }
}

function isThumb(x: unknown): x is Thumb {
  const t = x as Thumb | undefined;
  return !!t?.outer?.pixels && !!t.inner?.pixels && t.outer.pixels.length === t.outer.width * t.outer.height * 4;
}

// ---- Textures ----

function thumbTextures(t: Thumb): FiredTextures {
  return { outer: toTexture(t.outer), inner: toTexture(t.inner) };
}

/** Plain clay at thumbnail size: what a pot shows while its look is still coming. */
let placeholder: FiredTextures | null = null;
export function clayPlaceholder(): FiredTextures {
  if (!placeholder) {
    const outer = new SurfaceTexture(2048 / THUMB_FACTOR, 1024 / THUMB_FACTOR);
    fillBareClay(outer.pixels.data, outer.width, outer.height);
    const inner = new SurfaceTexture(INNER_W / THUMB_FACTOR, INNER_H / THUMB_FACTOR);
    const d = inner.pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = CLAY_INNER.r;
      d[i + 1] = CLAY_INNER.g;
      d[i + 2] = CLAY_INNER.b;
      d[i + 3] = 255;
    }
    placeholder = { outer, inner };
  }
  return placeholder;
}

/** Re-firings for thumbnails run one after another, so the shelf stays smooth. */
let queue: Promise<unknown> = Promise.resolve();

function remember(id: string, textures: FiredTextures): void {
  full.delete(id);
  full.set(id, textures);
  while (full.size > FULL_KEEP) full.delete(full.keys().next().value!);
}

/** A pot's shelf-size look, as soon as it can be had. Only rejects if aborted. */
export function getThumb(pot: Pot, signal: AbortSignal): Promise<FiredTextures> {
  const have = thumbs.get(pot.id);
  if (have) return Promise.resolve(have);
  let p = loading.get(pot.id);
  if (!p) {
    p = (async () => {
      const stored = await request((s) => s.get(key(pot.id)), 'readonly');
      if (isThumb(stored)) return thumbTextures(stored);
      const job = queue.then(() => refire(pot, signal));
      queue = job.catch(() => undefined);
      const fired = await job;
      const t = makeThumb(fired);
      void request((s) => s.put(t, key(pot.id)), 'readwrite');
      return thumbTextures(t);
    })();
    loading.set(pot.id, p);
    p.then(
      (tex) => thumbs.set(pot.id, tex),
      () => undefined,
    ).finally(() => loading.delete(pot.id));
  }
  return p;
}

/** A pot's full-size look (re-fired, 1–2 s), for looking at it up close. */
export async function getFull(pot: Pot, signal: AbortSignal, onProgress?: (p: number) => void): Promise<FiredTextures> {
  const have = full.get(pot.id);
  if (have) {
    remember(pot.id, have);
    return have;
  }
  const fired = await refire(pot, signal, onProgress);
  const textures = { outer: toTexture(fired.outer), inner: toTexture(fired.inner) };
  remember(pot.id, textures);
  if (!thumbs.has(pot.id)) storeThumb(pot.id, fired);
  return textures;
}

function storeThumb(id: string, fired: { outer: TexBuffers; inner: TexBuffers }): void {
  const t = makeThumb(fired);
  thumbs.set(id, thumbTextures(t));
  void request((s) => s.put(t, key(id)), 'readwrite');
}

/** A pot just went on the shelf: keep the firing we already have instead of redoing it. */
export function shelveTextures(id: string, textures: FiredTextures): void {
  remember(id, textures);
  storeThumb(id, { outer: fromTexture(textures.outer), inner: fromTexture(textures.inner) });
}

/** A pot was smashed: let its pictures go too. */
export function forgetPot(id: string): void {
  thumbs.delete(id);
  full.delete(id);
  void request((s) => s.delete(key(id)), 'readwrite');
}
