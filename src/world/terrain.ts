export const CHUNK_SIZE = 80;
export const CHUNK_SEGMENTS = 40;
export const VIEW_CHUNKS = 2;

export const WATER_LEVEL = 10.2;

export const CABIN_CONFIG = {
  x: -22,
  z: -18,
  groundY: 14.0,
  flatRadius: 12,
  blendRadius: 24,
} as const;

export const WATERFALL_CONFIG = {
  cliffX: 68,
  centerZ: 24,
  width: 15,
  topY: 38.2,
  bottomY: WATER_LEVEL,
  poolX: 59,
  poolRadius: 14,
} as const;

export const HERO_BUSH_CONFIG = {
  x: 7,
  z: 10,
} as const;

export const SPAWN_CONFIG = {
  x: -10,
  z: 4,
  yaw: -1.82, // Facing toward hero meadow bush & rocky waterfall vista with cabin to the left
} as const;

export function hash2i(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2i(ix, iz);
  const b = hash2i(ix + 1, iz);
  const c = hash2i(ix, iz + 1);
  const d = hash2i(ix + 1, iz + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm2D(x: number, z: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return value / norm;
}

/**
 * Winding river centerline Z coordinate for a given X in the lower valley.
 */
export function getRiverCenter(x: number): number {
  return 24 + Math.sin((60 - x) * 0.022) * 18 + Math.cos((60 - x) * 0.011) * 6;
}

/**
 * Distance to the winding footpath connecting the cabin porch to the meadow & waterfall overlook.
 */
export function getPathWeight(x: number, z: number): number {
  // Path runs roughly from cabin (-22, -11) -> spawn (-10, 4) -> meadow overlook (36, 10)
  if (x < -25 || x > 46) return 0;
  const t = clamp((x - -22) / (42 - -22), 0, 1);
  const pathZ = lerp(-11, 8, t) + Math.sin(t * Math.PI * 1.4) * 3.5;
  const dist = Math.abs(z - pathZ);
  const endFade = smoothstep(-25, -18, x) * (1 - smoothstep(38, 46, x));
  return (1 - smoothstep(1.3, 3.4, dist)) * endFade;
}

/**
 * Deterministic world terrain height at (x, z).
 */
export function getHeight(x: number, z: number): number {
  // Gentle rolling meadow base
  const macro = (fbm2D(x * 0.008 + 11.3, z * 0.008 + 5.7, 3) - 0.5) * 11;
  const detail = (valueNoise2D(x * 0.035, z * 0.035) - 0.5) * 2.2;
  let h = 14.5 + macro + detail;

  // Gentle outer rim hills beyond 90m radius so horizon feels enclosed naturally
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 85) {
    h += smoothstep(85, 190, distFromCenter) * 22;
  }

  // Waterfall plunge pool at base (59, 24), strictly west of the cliff face (x < 65)
  const poolDist = Math.hypot(x - WATERFALL_CONFIG.poolX, z - WATERFALL_CONFIG.centerZ);
  if (poolDist < WATERFALL_CONFIG.poolRadius + 6 && x < 66) {
    const cliffFade = 1 - smoothstep(61, 66, x);
    const poolCarve =
      (1 - smoothstep(WATERFALL_CONFIG.poolRadius - 4, WATERFALL_CONFIG.poolRadius + 6, poolDist)) *
      cliffFade;
    h = lerp(h, WATER_LEVEL - 2.6, poolCarve);
  }

  // Winding valley river downstream (x <= 61)
  if (x < 63) {
    const riverZ = getRiverCenter(x);
    const distToRiver = Math.abs(z - riverZ);
    if (distToRiver < 16) {
      const bankFade = smoothstep(58, 63, x);
      const carve = (1 - smoothstep(4.5, 16, distToRiver)) * (1 - bankFade);
      const bedY = WATER_LEVEL - 2.4;
      h = lerp(h, bedY, carve);
    }
  }

  // Eastern cliff & upper plateau (x >= 62) applied after pool/river so cliff rises cleanly
  const cliffFactor = smoothstep(62, 71, x);
  if (cliffFactor > 0) {
    const ridgeNoise = (fbm2D(x * 0.03 + 2.1, z * 0.03 + 7.4, 2) - 0.35) * 7;
    const plateauHeight = 40.5 + ridgeNoise;

    // Flanking cliff shoulders next to the waterfall gorge
    const distFromWfZ = Math.abs(z - WATERFALL_CONFIG.centerZ);
    const gorgeWall =
      smoothstep(7.5, 14, distFromWfZ) * (1 - smoothstep(26, 44, distFromWfZ));
    const gorgeShoulderHeight = gorgeWall * 9.5 * smoothstep(60, 69, x);

    // Carved upper stream channel feeding the waterfall lip
    const upperChannel = 1 - smoothstep(5.5, 11.5, distFromWfZ);

    const targetCliffY = plateauHeight + gorgeShoulderHeight;
    h = lerp(h, targetCliffY, cliffFactor);

    // Carve upper river bed at cliff lip and eastward
    if (x > 66 && upperChannel > 0) {
      const lipDepth = upperChannel * smoothstep(66, 70.5, x);
      h = lerp(h, 36.8, lipDepth * 0.94);
    }
  }

  // Cabin clearing plateau at (-22, -18)
  const cabinDist = Math.hypot(x - CABIN_CONFIG.x, z - CABIN_CONFIG.z);
  if (cabinDist < CABIN_CONFIG.blendRadius) {
    const t = 1 - smoothstep(CABIN_CONFIG.flatRadius, CABIN_CONFIG.blendRadius, cabinDist);
    h = lerp(h, CABIN_CONFIG.groundY, t);
  }

  // Keep spawn & hero bush meadow gently flat and welcoming
  const meadowDist = Math.hypot(x - 0, z - 2);
  if (meadowDist < 22) {
    const t = (1 - smoothstep(10, 22, meadowDist)) * 0.65;
    h = lerp(h, 14.2, t);
  }

  return h;
}

export function getSlope(x: number, z: number): number {
  const eps = 0.75;
  const hx = (getHeight(x + eps, z) - getHeight(x - eps, z)) / (2 * eps);
  const hz = (getHeight(x, z + eps) - getHeight(x, z - eps)) / (2 * eps);
  return Math.hypot(hx, hz);
}

export type TerrainBiome = 'meadow' | 'path' | 'cliff' | 'riverbed';

export function classifyTerrainBiome(x: number, z: number, y: number, slope: number): TerrainBiome {
  if (y < WATER_LEVEL + 0.55 && x < 64) {
    return 'riverbed';
  }
  if (slope > 0.62 || (x > 61 && y > 22 && slope > 0.42)) {
    return 'cliff';
  }
  if (getPathWeight(x, z) > 0.35) {
    return 'path';
  }
  return 'meadow';
}

/**
 * Returns linear-ready RGB vertex tint [0..1] multiplied against the procedural ground albedo texture.
 * Keeping base tint balanced ensures textures stay lush lime-emerald like Image 1 while encoding
 * sunlit patches, path warmth, cliff rock, riverbed sand, and foliage dappled AO.
 */
export function getTerrainVertexColor(
  x: number,
  z: number,
  y: number,
  slope: number
): [number, number, number] {
  const noise = valueNoise2D(x * 0.08 + 3.1, z * 0.08 + 9.4);
  const sunPatch = smoothstep(0.32, 0.78, valueNoise2D(x * 0.045 - 4.2, z * 0.045 + 1.8));

  // Rich sunlit chartreuse-emerald meadow tint (avoiding blown-out yellow-white)
  let r = lerp(0.68, 0.92, sunPatch) + (noise - 0.5) * 0.05;
  let g = lerp(0.84, 0.96, sunPatch) + (noise - 0.5) * 0.04;
  let b = lerp(0.55, 0.50, sunPatch);

  // Warm golden-earth footpath tint
  const pathW = getPathWeight(x, z);
  if (pathW > 0) {
    r = lerp(r, 0.95, pathW);
    g = lerp(g, 0.80, pathW);
    b = lerp(b, 0.48, pathW);
  }

  // Riverbed & wet shoreline tint
  if (y < WATER_LEVEL + 1.1 && x < 65) {
    const wet = 1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 1.1, y);
    r = lerp(r, 0.76, wet);
    g = lerp(g, 0.70, wet);
    b = lerp(b, 0.52, wet);
  }

  // Cliff & steep rock tint (warm slate-taupe rock matching Image 1 boulders)
  const rockFactor = smoothstep(0.32, 0.68, slope);
  if (rockFactor > 0) {
    r = lerp(r, 0.46 + noise * 0.1, rockFactor);
    g = lerp(g, 0.45 + noise * 0.09, rockFactor);
    b = lerp(b, 0.47 + noise * 0.08, rockFactor);
  }

  // Dappled ground shadow beneath the hero bush and cabin
  const heroDist = Math.hypot(x - HERO_BUSH_CONFIG.x, z - HERO_BUSH_CONFIG.z);
  if (heroDist < 5.5) {
    const ao = 1 - (1 - smoothstep(1.2, 5.5, heroDist)) * 0.42;
    r *= ao;
    g *= ao * 1.04;
    b *= ao * 0.85;
  }

  const cabinDist = Math.hypot(x - CABIN_CONFIG.x, z - CABIN_CONFIG.z);
  if (cabinDist < 7.5) {
    const ao = 1 - (1 - smoothstep(4.2, 7.5, cabinDist)) * 0.28;
    r *= ao;
    g *= ao;
    b *= ao;
  }

  return [clamp(r, 0.18, 1.05), clamp(g, 0.18, 1.05), clamp(b, 0.18, 1.05)];
}
