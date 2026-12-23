import type { ImageTypes } from "../types/electron";

export type OverlayColor = "white" | "black";

export interface OverlayColors {
  author: OverlayColor;
  song: OverlayColor;
  btn: OverlayColor;
  lyrics: OverlayColor;
}

export interface LoadedImage extends ImageTypes {
  colors: OverlayColors;
  /** Must match how the image was loaded, or the browser downloads it again. */
  crossOrigin?: "anonymous";
}

function loadElement(src: string, crossOrigin?: "anonymous"): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

/** Picks a readable text colour for the pixel at `x`/`y`, given as 0–1 fractions. */
function colorAt(img: HTMLImageElement, x: number, y: number): OverlayColor {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "white";

  // Copy just the sampled pixel instead of the whole image.
  const sx = Math.round(x * img.naturalWidth);
  const sy = Math.round(y * img.naturalHeight);
  ctx.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);

  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128 ? "white" : "black";
}

/** Downloads an image and works out the overlay text colours from that same copy. */
export async function loadImage(image: ImageTypes): Promise<LoadedImage> {
  try {
    const img = await loadElement(image.original_image, "anonymous");
    return {
      ...image,
      crossOrigin: "anonymous",
      colors: {
        author: colorAt(img, 0.05, 0.05),
        song: colorAt(img, 0.1, 0.9),
        btn: colorAt(img, 0.95, 0.05),
        lyrics: colorAt(img, 0.9, 0.9),
      },
    };
  } catch {
    // Without CORS headers the pixels can't be read, but the image can still be shown.
    await loadElement(image.original_image);
    return {
      ...image,
      colors: { author: "white", song: "white", btn: "white", lyrics: "white" },
    };
  }
}
