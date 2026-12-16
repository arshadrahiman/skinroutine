import type { FaceScanAnalysis, FaceSpotPin } from '@/types/skinroutine';

export interface PixelGrid {
  width: number;
  height: number;
  data: Uint8ClampedArray | number[];
}

export interface LiveFrameTelemetry {
  luminance: number; // 0..255
  lightingQuality: 'dim' | 'optimal' | 'bright';
  sharpness: number; // 0..100
  centerBalance: number; // 0..100
  readyToScan: boolean;
  guidance: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getPixelRGB(grid: PixelGrid, x: number, y: number): [number, number, number] {
  const cx = clamp(Math.round(x), 0, grid.width - 1);
  const cy = clamp(Math.round(y), 0, grid.height - 1);
  const idx = (cy * grid.width + cx) * 4;
  return [grid.data[idx] ?? 0, grid.data[idx + 1] ?? 0, grid.data[idx + 2] ?? 0];
}

function rgbLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function computeBaselineStats(grid: PixelGrid): {
  avgLum: number;
  avgR: number;
  avgG: number;
  avgB: number;
  baseRedExcess: number;
} {
  const xStart = Math.floor(grid.width * 0.26);
  const xEnd = Math.ceil(grid.width * 0.74);
  const yStart = Math.floor(grid.height * 0.22);
  const yEnd = Math.ceil(grid.height * 0.78);
  const stepX = Math.max(1, Math.floor((xEnd - xStart) / 24));
  const stepY = Math.max(1, Math.floor((yEnd - yStart) / 28));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += stepY) {
    for (let x = xStart; x < xEnd; x += stepX) {
      const [r, g, b] = getPixelRGB(grid, x, y);
      sumR += r;
      sumG += g;
      sumB += b;
      count += 1;
    }
  }

  if (count === 0) {
    return { avgLum: 128, avgR: 128, avgG: 128, avgB: 128, baseRedExcess: 0 };
  }

  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const avgLum = rgbLuminance(avgR, avgG, avgB);
  const baseRedExcess = avgR - (avgG * 0.58 + avgB * 0.42);

  return { avgLum, avgR, avgG, avgB, baseRedExcess };
}

export function analyzeLiveFrame(grid: PixelGrid): LiveFrameTelemetry {
  if (grid.width < 8 || grid.height < 8) {
    return {
      luminance: 128,
      lightingQuality: 'optimal',
      sharpness: 75,
      centerBalance: 80,
      readyToScan: true,
      guidance: 'Scanner ready — tap shutter or tap any facial zone',
    };
  }

  const baseline = computeBaselineStats(grid);
  const luminance = Math.round(baseline.avgLum);

  // Measure horizontal/vertical contrast gradient in center region for focus sharpness
  const xStart = Math.floor(grid.width * 0.32);
  const xEnd = Math.ceil(grid.width * 0.68);
  const yStart = Math.floor(grid.height * 0.28);
  const yEnd = Math.ceil(grid.height * 0.72);
  const step = Math.max(1, Math.floor((xEnd - xStart) / 18));

  let gradSum = 0;
  let gradCount = 0;
  for (let y = yStart; y < yEnd - step; y += step) {
    for (let x = xStart; x < xEnd - step; x += step) {
      const [r0, g0, b0] = getPixelRGB(grid, x, y);
      const [rx, gx, bx] = getPixelRGB(grid, x + step, y);
      const [ry, gy, by] = getPixelRGB(grid, x, y + step);
      const l0 = rgbLuminance(r0, g0, b0);
      const lx = rgbLuminance(rx, gx, bx);
      const ly = rgbLuminance(ry, gy, by);
      gradSum += Math.abs(l0 - lx) + Math.abs(l0 - ly);
      gradCount += 1;
    }
  }

  const avgGrad = gradCount > 0 ? gradSum / gradCount : 12;
  const sharpness = Math.round(clamp((avgGrad / 22) * 100, 28, 99));

  let lightingQuality: 'dim' | 'optimal' | 'bright' = 'optimal';
  if (luminance < 70) lightingQuality = 'dim';
  else if (luminance > 215) lightingQuality = 'bright';

  const centerBalance = Math.round(
    clamp(100 - Math.abs(luminance - 138) * 0.65, 35, 98),
  );

  const readyToScan = lightingQuality === 'optimal' && sharpness >= 40;
  const guidance =
    lightingQuality === 'dim'
      ? 'Move closer to soft natural light for clearer telemetry'
      : lightingQuality === 'bright'
        ? 'Avoid harsh direct glare for balanced tone reading'
        : sharpness < 40
          ? 'Hold steady inside the biometric frame'
          : 'Optimal light & lock — tap any spot or press scan';

  return {
    luminance,
    lightingQuality,
    sharpness,
    centerBalance,
    readyToScan,
    guidance,
  };
}

export function resolveFacialZone(
  xPct: number,
  yPct: number,
  angle: 'front' | 'left' | 'right',
): string {
  const x = clamp(xPct, 0, 100);
  const y = clamp(yPct, 0, 100);

  if (y < 33) {
    if (x < 34 || x > 66) return 'Temple / Brow';
    return 'Forehead';
  }
  if (y >= 33 && y < 48) {
    if (x >= 43 && x <= 57) return 'Nose Bridge';
    if (x < 43) return angle === 'right' ? 'Outer Cheek' : 'Left Under-Eye';
    return angle === 'left' ? 'Outer Cheek' : 'Right Under-Eye';
  }
  if (y >= 48 && y < 68) {
    if (x >= 44 && x <= 56) return 'T-Zone / Nose';
    if (x < 44) return angle === 'right' ? 'Jaw / Cheek' : 'Left Cheek';
    return angle === 'left' ? 'Jaw / Cheek' : 'Right Cheek';
  }
  if (x >= 40 && x <= 60) return 'Chin / Perioral';
  return 'Jawline';
}

export function analyzeSpotRegion(
  grid: PixelGrid,
  xPct: number,
  yPct: number,
  angle: 'front' | 'left' | 'right',
  options?: { id?: string; isUserSpot?: boolean; baseline?: ReturnType<typeof computeBaselineStats> },
): FaceSpotPin {
  const nx = clamp(xPct, 2, 98);
  const ny = clamp(yPct, 2, 98);
  const baseline = options?.baseline ?? computeBaselineStats(grid);

  const cx = (nx / 100) * grid.width;
  const cy = (ny / 100) * grid.height;
  const radius = Math.max(2, Math.round(Math.min(grid.width, grid.height) * 0.045));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const lums: number[] = [];

  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const [r, g, b] = getPixelRGB(grid, cx + dx, cy + dy);
      sumR += r;
      sumG += g;
      sumB += b;
      lums.push(rgbLuminance(r, g, b));
    }
  }

  const count = Math.max(1, lums.length);
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const localLum = rgbLuminance(avgR, avgG, avgB);

  let varianceSum = 0;
  for (const l of lums) {
    const diff = l - localLum;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / count);

  const localRedExcess = avgR - (avgG * 0.58 + avgB * 0.42);
  const redDelta = localRedExcess - baseline.baseRedExcess;
  const rednessScore = Math.round(
    clamp(22 + Math.max(0, localRedExcess) * 0.85 + Math.max(0, redDelta) * 1.65, 8, 96),
  );

  // Localized darkening or warm pigment shift compared to face baseline
  const lumDrop = Math.max(0, baseline.avgLum - localLum);
  const warmPigmentRatio = Math.max(0, (avgR + avgG * 0.7) / 2 - avgB);
  const pigmentationScore = Math.round(
    clamp(16 + lumDrop * 1.45 + warmPigmentRatio * 0.32, 6, 95),
  );

  // Texture smoothness (higher = smoother surface)
  const textureScore = Math.round(clamp(94 - stdDev * 2.1, 22, 96));

  // Hydration radiance estimate: smooth texture + balanced mid-range luminance
  const lumBalancePenalty = Math.abs(localLum - 142) * 0.16;
  const hydrationScore = Math.round(
    clamp(textureScore * 0.68 + (100 - lumBalancePenalty) * 0.32, 24, 96),
  );

  const zone = resolveFacialZone(nx, ny, angle);

  let label = 'Balanced Clear Zone';
  let severity: FaceSpotPin['severity'] = 'low';
  let tip =
    'Barrier tone looks steady here. Maintain gentle cleansing, daily moisturiser, and broad-spectrum SPF 50+.';

  if (rednessScore >= 64 && textureScore < 64) {
    label = 'Active Spot / Congestion';
    severity = 'elevated';
    tip =
      'Avoid picking or over-exfoliating this spot. Keep Azelaic Acid / Tretinoin strictly pea-sized and buffer with soothing moisturiser if tender.';
  } else if (rednessScore >= 58) {
    label = 'Localized Redness';
    severity = rednessScore >= 75 ? 'elevated' : 'moderate';
    tip =
      'Calmness focus detected. Apply Dr. Althea 345 Relief Cream or Cetaphil Radiance Moisturiser first around this zone before PM actives.';
  } else if (pigmentationScore >= 58) {
    label = 'Pigmentation Focus';
    severity = pigmentationScore >= 75 ? 'elevated' : 'moderate';
    tip =
      'Even-tone focus area. Consistent morning SPF 50+ plus scheduled Azelaic Acid days help fade post-blemish marks over weeks 4–8.';
  } else if (textureScore < 54 || hydrationScore < 50) {
    label = 'Dryness / Texture Zone';
    severity = 'moderate';
    tip =
      'Mild surface dryness detected. Layer extra barrier moisturiser here and skip actives on recovery nights until supple.';
  }

  return {
    id: options?.id ?? `spot-${Math.round(nx)}-${Math.round(ny)}-${Date.now().toString(36)}`,
    x: Number(nx.toFixed(1)),
    y: Number(ny.toFixed(1)),
    zone,
    label,
    severity,
    rednessScore,
    pigmentationScore,
    textureScore,
    hydrationScore,
    tip,
    isUserSpot: options?.isUserSpot,
  };
}

function getZoneAnchors(angle: 'front' | 'left' | 'right'): Array<{ x: number; y: number }> {
  if (angle === 'left') {
    return [
      { x: 46, y: 24 }, // Forehead
      { x: 58, y: 55 }, // Left Cheek (facing camera)
      { x: 35, y: 52 }, // Nose / T-Zone
      { x: 64, y: 69 }, // Jawline
      { x: 46, y: 77 }, // Chin
    ];
  }
  if (angle === 'right') {
    return [
      { x: 54, y: 24 }, // Forehead
      { x: 42, y: 55 }, // Right Cheek (facing camera)
      { x: 65, y: 52 }, // Nose / T-Zone
      { x: 36, y: 69 }, // Jawline
      { x: 54, y: 77 }, // Chin
    ];
  }
  return [
    { x: 50, y: 24 }, // Forehead
    { x: 34, y: 54 }, // Left Cheek
    { x: 50, y: 52 }, // T-Zone / Nose
    { x: 66, y: 54 }, // Right Cheek
    { x: 50, y: 77 }, // Chin
  ];
}

export function runFullFaceScan(
  grid: PixelGrid,
  angle: 'front' | 'left' | 'right',
  customPoints: Array<{ x: number; y: number }> = [],
): FaceScanAnalysis {
  const live = analyzeLiveFrame(grid);
  const baseline = computeBaselineStats(grid);

  const zoneSpots = getZoneAnchors(angle).map((pt, i) =>
    analyzeSpotRegion(grid, pt.x, pt.y, angle, {
      id: `zone-${i + 1}`,
      isUserSpot: false,
      baseline,
    }),
  );

  const userSpots = customPoints.map((pt, i) =>
    analyzeSpotRegion(grid, pt.x, pt.y, angle, {
      id: `user-${i + 1}-${Date.now().toString(36)}`,
      isUserSpot: true,
      baseline,
    }),
  );

  const allSpots = [...zoneSpots, ...userSpots];

  const avgRed = allSpots.reduce((acc, s) => acc + s.rednessScore, 0) / allSpots.length;
  const avgPigment = allSpots.reduce((acc, s) => acc + s.pigmentationScore, 0) / allSpots.length;
  const avgTexture = allSpots.reduce((acc, s) => acc + s.textureScore, 0) / allSpots.length;
  const avgHydration = allSpots.reduce((acc, s) => acc + s.hydrationScore, 0) / allSpots.length;

  const calmness = Math.round(clamp(108 - avgRed * 0.85, 25, 98));
  const evenness = Math.round(clamp(106 - avgPigment * 0.82, 28, 98));
  const clarity = Math.round(clamp(avgTexture * 0.65 + calmness * 0.35, 30, 98));
  const hydration = Math.round(clamp(avgHydration, 30, 98));

  const overallScore = Math.round(
    clarity * 0.28 + calmness * 0.26 + evenness * 0.22 + hydration * 0.24,
  );

  const toFiveScale = (badnessPct: number) => Math.round(clamp((badnessPct / 100) * 5, 0, 5));
  const suggestedJournal = {
    dryness: toFiveScale(100 - hydration),
    redness: toFiveScale(avgRed - 15),
    acne: toFiveScale((100 - clarity) * 0.85),
    pigmentation: toFiveScale(avgPigment - 12),
    hydration: Math.round(clamp((hydration / 100) * 5, 1, 5)),
  };

  const focusSpots = allSpots.filter((s) => s.severity !== 'low');
  const summary =
    focusSpots.length === 0
      ? 'Skin tone and barrier radiance look well balanced across all scanned zones.'
      : `Detected ${focusSpots.length} priority ${focusSpots.length === 1 ? 'zone' : 'zones'} (${focusSpots
          .slice(0, 2)
          .map((s) => s.zone)
          .join(' & ')}). Tap any pin on your face to inspect targeted care guidance.`;

  return {
    overallScore,
    lightingQuality: live.lightingQuality,
    metrics: {
      clarity,
      calmness,
      evenness,
      hydration,
    },
    suggestedJournal,
    spots: allSpots,
    summary,
    scannedAt: new Date().toISOString(),
  };
}
