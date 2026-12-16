import { describe, expect, it } from 'vitest';
import {
  analyzeLiveFrame,
  analyzeSpotRegion,
  resolveFacialZone,
  runFullFaceScan,
  type PixelGrid,
} from '@/lib/face-analysis';

function makeGrid(
  width: number,
  height: number,
  rgbFn: (x: number, y: number) => [number, number, number],
): PixelGrid {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = rgbFn(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return { width, height, data };
}

describe('Face Analysis & Spot Telemetry Engine', () => {
  it('maps facial zones accurately for front and side angles', () => {
    expect(resolveFacialZone(50, 22, 'front')).toBe('Forehead');
    expect(resolveFacialZone(50, 55, 'front')).toBe('T-Zone / Nose');
    expect(resolveFacialZone(30, 55, 'front')).toBe('Left Cheek');
    expect(resolveFacialZone(70, 55, 'front')).toBe('Right Cheek');
    expect(resolveFacialZone(50, 80, 'front')).toBe('Chin / Perioral');
  });

  it('detects dim vs optimal lighting in live frame telemetry', () => {
    const dimGrid = makeGrid(60, 80, () => [25, 22, 20]);
    const dim = analyzeLiveFrame(dimGrid);
    expect(dim.lightingQuality).toBe('dim');
    expect(dim.readyToScan).toBe(false);

    const balancedGrid = makeGrid(60, 80, (x, y) => [
      180 + ((x + y) % 3) * 10,
      145 + ((x * 2) % 3) * 8,
      125,
    ]);
    const optimal = analyzeLiveFrame(balancedGrid);
    expect(optimal.lightingQuality).toBe('optimal');
    expect(optimal.sharpness).toBeGreaterThanOrEqual(40);
    expect(optimal.readyToScan).toBe(true);
  });

  it('identifies elevated redness at a clicked erythema spot vs balanced baseline', () => {
    const grid = makeGrid(100, 100, (x, y) => {
      // Red spot centered around (34%, 54%)
      const dist = Math.hypot(x - 34, y - 54);
      if (dist <= 6) {
        return [230, 105, 95];
      }
      return [195, 162, 142];
    });

    const redSpot = analyzeSpotRegion(grid, 34, 54, 'front', { isUserSpot: true });
    const clearSpot = analyzeSpotRegion(grid, 66, 54, 'front', { isUserSpot: true });

    expect(redSpot.zone).toBe('Left Cheek');
    expect(redSpot.rednessScore).toBeGreaterThan(clearSpot.rednessScore + 25);
    expect(redSpot.severity).not.toBe('low');
    expect(clearSpot.severity).toBe('low');
  });

  it('runs a full 5-zone + custom spot scan and generates journal suggestions', () => {
    const grid = makeGrid(100, 100, (x, y) => {
      if (Math.hypot(x - 50, y - 77) <= 5) return [120, 90, 75]; // darker spot on chin
      return [195, 165, 145];
    });

    const scan = runFullFaceScan(grid, 'front', [{ x: 50, y: 77 }]);
    expect(scan.overallScore).toBeGreaterThan(0);
    expect(scan.overallScore).toBeLessThanOrEqual(100);
    expect(scan.spots.length).toBe(6); // 5 zone anchors + 1 custom spot
    expect(scan.spots[5].isUserSpot).toBe(true);
    expect(scan.suggestedJournal.hydration).toBeGreaterThanOrEqual(1);
    expect(scan.suggestedJournal.hydration).toBeLessThanOrEqual(5);
  });
});
