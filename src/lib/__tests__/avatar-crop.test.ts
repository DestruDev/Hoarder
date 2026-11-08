import { describe, expect, it } from 'vitest';

import { clampOffset, cropRect, maxOffset } from '@/lib/avatar-crop';

const landscape = { width: 4000, height: 3000 };
const VIEWPORT = 300;

describe('avatar crop', () => {
  it('crops the centered square at zoom 1 with no drag', () => {
    expect(cropRect(landscape, VIEWPORT, 1, { x: 0, y: 0 })).toEqual({
      originX: 500,
      originY: 0,
      width: 3000,
      height: 3000,
    });
  });

  it('crops a smaller square when zoomed in', () => {
    // 2x zoom: the viewport covers half the short side.
    expect(cropRect(landscape, VIEWPORT, 2, { x: 0, y: 0 })).toEqual({
      originX: 1250,
      originY: 750,
      width: 1500,
      height: 1500,
    });
  });

  it('dragging the photo right shows more of its left side', () => {
    // Scale at zoom 1 is 0.1 point per pixel, so a 50pt drag is 500px.
    expect(cropRect(landscape, VIEWPORT, 1, { x: 50, y: 0 }).originX).toBe(0);
    expect(cropRect(landscape, VIEWPORT, 1, { x: -50, y: 0 }).originX).toBe(1000);
  });

  it('never lets an edge of the photo into the viewport', () => {
    // At zoom 1 the landscape photo can only slide sideways, by 50pt.
    expect(maxOffset(landscape, VIEWPORT, 1)).toEqual({ x: 50, y: 0 });
    expect(clampOffset({ x: 400, y: -90 }, landscape, VIEWPORT, 1)).toEqual({ x: 50, y: -0 });
    const rect = cropRect(landscape, VIEWPORT, 1, { x: 9999, y: 9999 });
    expect(rect.originX).toBeGreaterThanOrEqual(0);
    expect(rect.originY).toBeGreaterThanOrEqual(0);
    expect(rect.originX + rect.width).toBeLessThanOrEqual(landscape.width);
    expect(rect.originY + rect.height).toBeLessThanOrEqual(landscape.height);
  });

  it('clamps zoom to the allowed range', () => {
    expect(cropRect(landscape, VIEWPORT, 0.2, { x: 0, y: 0 }).width).toBe(3000);
    expect(cropRect(landscape, VIEWPORT, 100, { x: 0, y: 0 }).width).toBe(750);
  });
});
