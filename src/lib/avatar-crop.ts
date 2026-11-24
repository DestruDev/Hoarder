// Geometry for the photo crop screen: a viewport (a circle for avatars, a wide
// rectangle for banners) over the photo. The photo is drawn centered, scaled so
// it covers the viewport at zoom 1, then zoomed and dragged by the user. Kept
// free of React Native so it can be unit tested; the worklet directives let the
// gesture handlers call these on the UI thread.
//
// A viewport is a Size, or a number for a square of that side.

export const MAX_ZOOM = 4;

export type Size = { width: number; height: number };
export type CropRect = { originX: number; originY: number; width: number; height: number };
export type Viewport = number | Size;

function viewportSize(viewport: Viewport): Size {
  'worklet';
  return typeof viewport === 'number' ? { width: viewport, height: viewport } : viewport;
}

// Scale that makes the photo exactly cover the viewport (zoom 1).
export function coverScale(image: Size, viewport: Viewport): number {
  'worklet';
  const view = viewportSize(viewport);
  return Math.max(view.width / image.width, view.height / image.height);
}

export function clampZoom(zoom: number): number {
  'worklet';
  return Math.min(MAX_ZOOM, Math.max(1, zoom));
}

// Furthest the photo's center may move from the viewport's center, per axis,
// before an edge would show inside the viewport.
export function maxOffset(image: Size, viewport: Viewport, zoom: number): { x: number; y: number } {
  'worklet';
  const view = viewportSize(viewport);
  const scale = coverScale(image, viewport) * zoom;
  return {
    x: Math.max(0, (image.width * scale - view.width) / 2),
    y: Math.max(0, (image.height * scale - view.height) / 2),
  };
}

export function clampOffset(
  offset: { x: number; y: number },
  image: Size,
  viewport: Viewport,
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
export function cropRect(image: Size, viewport: Viewport, zoom: number, offset: { x: number; y: number }): CropRect {
  const view = viewportSize(viewport);
  const scale = coverScale(image, viewport) * clampZoom(zoom);
  const width = Math.min(image.width, view.width / scale);
  const height = Math.min(image.height, view.height / scale);
  const clamped = clampOffset(offset, image, viewport, clampZoom(zoom));
  const centerX = image.width / 2 - clamped.x / scale;
  const centerY = image.height / 2 - clamped.y / scale;
  const originX = Math.min(image.width - width, Math.max(0, centerX - width / 2));
  const originY = Math.min(image.height - height, Math.max(0, centerY - height / 2));
  return {
    originX: Math.round(originX),
    originY: Math.round(originY),
    width: Math.floor(width),
    height: Math.floor(height),
  };
}
