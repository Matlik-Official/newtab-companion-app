import type { ImageTypes } from "../types/electron";
import { loadElement } from "./load-image";
import { searchImages, toImage } from "./wallpaper-api";

/** A colour in OKLab, where distance is close to how different colours look. */
type Lab = [l: number, a: number, b: number];
/** An image's main colours and how much each one counts. Weights add up to 1. */
export type Palette = { lab: Lab; weight: number }[];

interface Wallpaper {
  image: ImageTypes;
  palette: Palette;
}

const SAMPLE_SIZE = 24;
const MAX_COLORS = 6;
/** Colours closer than this count as the same one. */
const MERGE_DISTANCE = 0.09;
/** How many of the closest wallpapers to rotate through. */
const POOL_SIZE = 8;
/** Must be smaller than the pool, so there is always one left to show. */
const REMEMBER_SHOWN = 5;
const PARALLEL_DOWNLOADS = 8;
const LIST_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const CACHE_KEY = "wallpaper-palettes-v1";

function toLab(r: number, g: number, b: number): Lab {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Hue counts for more than brightness: a dark and a light blue still match. */
function distance(x: Lab, y: Lab): number {
  return Math.hypot((x[0] - y[0]) * 0.5, (x[1] - y[1]) * 2, (x[2] - y[2]) * 2);
}

function paletteOf(img: HTMLImageElement): Palette {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

  const groups: Palette = [];
  for (let i = 0; i < data.length; i += 4) {
    const lab = toLab(data[i], data[i + 1], data[i + 2]);
    // Strong colours give an image its character, so they count for more than greys.
    const weight = 0.02 + Math.hypot(lab[1], lab[2]);
    const group = groups.find((g) => distance(g.lab, lab) < MERGE_DISTANCE);
    if (!group) {
      groups.push({ lab, weight });
      continue;
    }
    group.weight += weight;
    const share = weight / group.weight;
    group.lab = group.lab.map((v, k) => v + (lab[k] - v) * share) as Lab;
  }

  const top = groups.sort((x, y) => y.weight - x.weight).slice(0, MAX_COLORS);
  const total = top.reduce((sum, g) => sum + g.weight, 0);
  return top.map((g) => ({ lab: g.lab, weight: g.weight / total }));
}

/** How far the colours of `from` are from their nearest colours in `to`. */
function missing(from: Palette, to: Palette): number {
  return from.reduce(
    (sum, { lab, weight }) => sum + weight * Math.min(...to.map((c) => distance(lab, c.lab))),
    0
  );
}

function difference(x: Palette, y: Palette): number {
  return missing(x, y) + missing(y, x);
}

/** Reads the main colours of an image. Fails if the server doesn't allow it. */
export async function readPalette(url: string): Promise<Palette> {
  return paletteOf(await loadElement(url, "anonymous"));
}

function readCache(): Record<string, Palette> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

async function loadWallpapers(): Promise<Wallpaper[]> {
  const { photos } = await searchImages({ query: "", page: 1, perPage: 1000 });
  const cached = readCache();
  const palettes: Record<string, Palette> = {};
  const wallpapers: Wallpaper[] = [];
  const queue = [...photos];

  await Promise.all(
    Array.from({ length: PARALLEL_DOWNLOADS }, async () => {
      for (let photo = queue.pop(); photo; photo = queue.pop()) {
        try {
          // The pixelated copy is about 1 KB and keeps the colours.
          const palette = cached[photo.uuid] ?? (await readPalette(photo.pixelated_url));
          palettes[photo.uuid] = palette;
          wallpapers.push({ image: toImage(photo), palette });
        } catch {
          // Leave out an image that can't be read; it's tried again next time.
        }
      }
    })
  );

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(palettes));
  } catch {
    // Only a cache: without it the colours are read again on the next start.
  }
  return wallpapers;
}

let wallpapers: Wallpaper[] = [];
let loadedAt = 0;
let loading = false;
let shown: number[] = [];

/** Reads the wallpapers' colours in the background, at most once every few hours. */
export function prepareWallpapers(): void {
  if (loading || (wallpapers.length > 0 && Date.now() - loadedAt < LIST_MAX_AGE_MS)) return;
  loading = true;
  loadWallpapers()
    .then((loaded) => {
      if (loaded.length === 0) return;
      wallpapers = loaded;
      loadedAt = Date.now();
    })
    .catch((err) => console.warn("[wallpaper] couldn't read colours", err))
    .finally(() => {
      loading = false;
    });
}

/** The wallpapers closest to a palette, best first. */
export function closestWallpapers(palette: Palette, count = POOL_SIZE): ImageTypes[] {
  return wallpapers
    .map(({ image, palette: other }) => ({ image, score: difference(palette, other) }))
    .sort((x, y) => x.score - y.score)
    .slice(0, count)
    .map(({ image }) => image);
}

/**
 * Picks a wallpaper that suits the palette, avoiding the ones just shown.
 * @returns null while the wallpapers' colours are still being read
 */
export function pickMatchingWallpaper(palette: Palette): ImageTypes | null {
  prepareWallpapers();
  const options = closestWallpapers(palette).filter(({ id }) => !shown.includes(id));
  if (options.length === 0) return null;
  const image = options[Math.floor(Math.random() * options.length)];
  shown = [image.id, ...shown].slice(0, REMEMBER_SHOWN);
  return image;
}
