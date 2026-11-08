// Geometry for the avatar crop screen: a square viewport (shown as a circle)
// over the photo. The photo is drawn centered, scaled so it covers the viewport
// at zoom 1, then zoomed and dragged by the user. Kept free of React Native so
// it can be unit tested; the worklet directives let the gesture handlers call
// these on the UI thread.

export const MAX_ZOOM = 4;

export type Size = { width: number; height: number };
export type CropRect = { originX: number; originY: number; width: number; height: number };

// Scale that makes the photo exactly cover the viewport (zoom 1).
export function coverScale(image: Size, viewport: number): number {
  'worklet';
  return viewport / Math.min(image.width, image.height);
}

export function clampZoom(zoom: number): number {
  'worklet';
  return Math.min(MAX_ZOOM, Math.max(1, zoom));
}

// Furthest the photo's center may move from the viewport's center, per axis,
// before an edge would show inside the viewport.
export function maxOffset(image: Size, viewport: number, zoom: number): { x: number; y: number } {
  'worklet';
  const scale = coverScale(image, viewport) * zoom;
  return {
    x: Math.max(0, (image.width * scale - viewport) / 2),
    y: Math.max(0, (image.height * scale - viewport) / 2),
  };
}

export function clampOffset(
  offset: { x: number; y: number },
  image: Size,
  viewport: number,
  zoom: number,
): { x: number; y: number } {
  'worklet';
  const max = maxOffset(image, viewport, zoom);
  return {
    x: Math.min(max.x, Math.max(-max.x, offset.x)),
    y: Math.min(max.y, Math.max(-max.y, offset.y)),
  };
}

// The part of the photo (in its own pixels) inside the viewport. `offset` is how
// far the photo's center sits from the viewport's center, in screen points.
export function cropRect(image: Size, viewport: number, zoom: number, offset: { x: number; y: number }): CropRect {
  const scale = coverScale(image, viewport) * clampZoom(zoom);
  const side = Math.min(image.width, image.height, viewport / scale);
  const clamped = clampOffset(offset, image, viewport, clampZoom(zoom));
  const centerX = image.width / 2 - clamped.x / scale;
  const centerY = image.height / 2 - clamped.y / scale;
  const originX = Math.min(image.width - side, Math.max(0, centerX - side / 2));
  const originY = Math.min(image.height - side, Math.max(0, centerY - side / 2));
  return {
    originX: Math.round(originX),
    originY: Math.round(originY),
    width: Math.floor(side),
    height: Math.floor(side),
  };
}
