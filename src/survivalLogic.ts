export type MaterialId =
  | 'wood'
  | 'stone'
  | 'sticks'
  | 'leaves'
  | 'clay'
  | 'sand'
  | 'iron_ore'
  | 'coal'
  | 'copper'
  | 'fibres'
  | 'feathers'
  | 'hide'
  | 'rope'
  | 'glass'
  | 'scrap'
  | 'charcoal'
  | 'flint'
  | 'resin'
  | 'plant'
  | 'cloth';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  color: string;
  category: 'Raw' | 'Mineral' | 'Organic' | 'Refined';
  source: string;
}

export const MATERIALS: readonly MaterialDef[] = [
  { id: 'wood', name: 'Timber Wood', color: '#d99a56', category: 'Raw', source: 'Chop trees & wooden crates' },
  { id: 'stone', name: 'Quarry Stone', color: '#9db2c4', category: 'Raw', source: 'Mine boulders & cliff outcrops' },
  { id: 'sticks', name: 'Dry Sticks', color: '#b57b45', category: 'Raw', source: 'Forage forest bushes & trees' },
  { id: 'leaves', name: 'Foliage Leaves', color: '#6fd94a', category: 'Organic', source: 'Forage bushes & felled crowns' },
  { id: 'clay', name: 'River Clay', color: '#c46c4b', category: 'Raw', source: 'Gather along riverbanks & pool' },
  { id: 'sand', name: 'Silica Sand', color: '#f0cc75', category: 'Raw', source: 'Gather on beaches & desert dunes' },
  { id: 'iron_ore', name: 'Iron Ore', color: '#7a8a9c', category: 'Mineral', source: 'Mine dark mountain boulders' },
  { id: 'coal', name: 'Black Coal', color: '#4c5460', category: 'Mineral', source: 'Mine rocky outcrops or burn wood' },
  { id: 'copper', name: 'Copper Ore', color: '#d97642', category: 'Mineral', source: 'Mine rocky desert & ridge boulders' },
  { id: 'fibres', name: 'Plant Fibres', color: '#9be063', category: 'Organic', source: 'Harvest tall meadow bushes' },
  { id: 'feathers', name: 'Wild Feathers', color: '#f2f5f7', category: 'Organic', source: 'Forage nests & night creatures' },
  { id: 'hide', name: 'Animal Hide', color: '#965c3a', category: 'Organic', source: 'Drop from defeated creatures' },
  { id: 'rope', name: 'Braided Rope', color: '#d4b886', category: 'Refined', source: 'Refine Plant Fibres on bench' },
  { id: 'glass', name: 'Clear Glass', color: '#8ae8ff', category: 'Refined', source: 'Smelt Silica Sand & Coal' },
  { id: 'scrap', name: 'Metal Scraps', color: '#85e0a3', category: 'Refined', source: 'Smelt Iron Ore or salvage barrels' },
  { id: 'charcoal', name: 'Charcoal', color: '#646e78', category: 'Refined', source: 'Kiln-burn Timber Wood & Sticks' },
  { id: 'flint', name: 'Sharp Flint', color: '#a8b4c0', category: 'Mineral', source: 'Mine river stones & boulders' },
  { id: 'resin', name: 'Pine Resin', color: '#ffb838', category: 'Organic', source: 'Chop pine & forest tree trunks' },
  { id: 'plant', name: 'Medicinal Herbs', color: '#45db8e', category: 'Organic', source: 'Forage meadow wildflowers' },
  { id: 'cloth', name: 'Woven Cloth', color: '#e8d7bc', category: 'Refined', source: 'Weave Fibres & Animal Hide' },
] as const;

export type CraftCategory =
  | 'Tools & Gear'
  | 'Weapons & Ammo'
  | 'Survival & Fuel'
  | 'Building'
  | 'Refining';

export interface RecipeDef {
  id: string;
  name: string;
  category: CraftCategory;
  desc: string;
  inputs: Partial<Record<MaterialId, number>>;
  outputLabel: string;
  maxOnce?: boolean;
}

export const CRAFT_RECIPES: readonly RecipeDef[] = [
  {
    id: 'refine_charcoal',
    name: 'Kiln Charcoal (x3)',
    category: 'Refining',
    desc: 'Slow-burn dry timber and sticks into dense fuel charcoal.',
    inputs: { wood: 2, sticks: 2 },
    outputLabel: '+3 Charcoal',
  },
  {
    id: 'refine_rope',
    name: 'Braided Rope (x2)',
    category: 'Refining',
    desc: 'Twist tough plant fibres with pine resin for construction.',
    inputs: { fibres: 3, sticks: 1 },
    outputLabel: '+2 Rope',
  },
  {
    id: 'refine_glass',
    name: 'Tempered Glass (x2)',
    category: 'Refining',
    desc: 'Smelt silica sand over coal heat into clear window panes.',
    inputs: { sand: 3, coal: 1 },
    outputLabel: '+2 Glass',
  },
  {
    id: 'refine_scrap',
    name: 'Smelt Metal Scraps (x3)',
    category: 'Refining',
    desc: 'Refine raw iron & copper ore with charcoal into usable metal.',
    inputs: { iron_ore: 2, coal: 1 },
    outputLabel: '+3 Metal Scraps',
  },
  {
    id: 'refine_cloth',
    name: 'Woven Field Cloth (x2)',
    category: 'Refining',
    desc: 'Loom plant fibres and leaves into durable bandage cloth.',
    inputs: { fibres: 2, leaves: 2 },
    outputLabel: '+2 Cloth',
  },
  {
    id: 'steel_axe',
    name: 'Steel Axe (2x Chop)',
    category: 'Tools & Gear',
    desc: 'Forged iron edge & resin-bound handle fells trees in half the swings.',
    inputs: { wood: 3, iron_ore: 2, rope: 1, scrap: 2 },
    outputLabel: '2x Axe Damage',
    maxOnce: true,
  },
  {
    id: 'reinforced_pack',
    name: 'Expedition Rucksack',
    category: 'Tools & Gear',
    desc: 'Heavy stitched hide & cloth frame expands field carrying capacity.',
    inputs: { hide: 2, cloth: 2, rope: 2 },
    outputLabel: '90L Pack Capacity',
    maxOnce: true,
  },
  {
    id: 'craft_battery',
    name: 'Flashlight Batteries (x2)',
    category: 'Tools & Gear',
    desc: 'Copper-core lithium cells to power your cabin flashlight at night.',
    inputs: { scrap: 1, copper: 1, coal: 1 },
    outputLabel: '+2 Batteries',
  },
  {
    id: 'craft_rifle_ammo',
    name: '5.56mm Rifle Mag (+30)',
    category: 'Weapons & Ammo',
    desc: 'Press copper-jacketed rounds with charcoal propellant.',
    inputs: { scrap: 1, copper: 1, charcoal: 1 },
    outputLabel: '+30 Rifle Ammo',
  },
  {
    id: 'craft_sg_ammo',
    name: '12G Buckshot (+12)',
    category: 'Weapons & Ammo',
    desc: 'Hand-load heavy shot shells with flint & metal pellets.',
    inputs: { scrap: 1, flint: 1, charcoal: 1 },
    outputLabel: '+12 Shells',
  },
  {
    id: 'craft_torch_kit',
    name: 'Resin Torch Bundle (+2 Wood)',
    category: 'Weapons & Ammo',
    desc: 'Oil-soaked sticks & resin for long-burning camp perimeter light.',
    inputs: { sticks: 3, resin: 2, cloth: 1 },
    outputLabel: '+3 Wood · +2 Torch Fuel',
  },
  {
    id: 'craft_medkit',
    name: 'Herbal Medkit (+1)',
    category: 'Survival & Fuel',
    desc: 'Antiseptic herbs wrapped in clean field cloth (+45 HP).',
    inputs: { plant: 2, cloth: 1, leaves: 1 },
    outputLabel: '+1 Medkit',
  },
  {
    id: 'craft_fuel',
    name: 'Synthetic Jerrycan (+1 Can)',
    category: 'Survival & Fuel',
    desc: 'Distill pine resin, charcoal & scrap into off-road pickup fuel.',
    inputs: { resin: 2, charcoal: 2, scrap: 2 },
    outputLabel: '+1 Fuel Can',
  },
  {
    id: 'craft_turbo',
    name: 'Truck Turbo & Grip Kit',
    category: 'Survival & Fuel',
    desc: 'Copper intercooler & iron chains boost top speed and hill traction.',
    inputs: { copper: 2, scrap: 3, stone: 2, rubber_resin: undefined } as unknown as Partial<Record<MaterialId, number>>,
    outputLabel: 'Turbo + Traction',
    maxOnce: true,
  },
  {
    id: 'build_timber_pack',
    name: 'Milled House Bundle',
    category: 'Building',
    desc: 'Pre-cut timber, stone blocks & glass panes for quick base walls.',
    inputs: { clay: 2, sticks: 3, leaves: 2 },
    outputLabel: '+5 Wood · +3 Stone · +1 Glass',
  },
  {
    id: 'build_armor_door',
    name: 'Reinforced Cabin Hinges',
    category: 'Building',
    desc: 'Forged iron & copper hardware supplying extra base scrap.',
    inputs: { iron_ore: 2, copper: 1, wood: 1 },
    outputLabel: '+4 Scrap · +2 Wood',
  },
];

// Clean up any undefined input keys on craft_turbo
(CRAFT_RECIPES.find((r) => r.id === 'craft_turbo')!.inputs) = {
  copper: 2,
  scrap: 3,
  stone: 2,
  resin: 1,
};

export type InventoryMap = Record<MaterialId, number>;

export function createStarterInventory(): InventoryMap {
  return {
    wood: 8,
    stone: 6,
    sticks: 4,
    leaves: 4,
    clay: 2,
    sand: 3,
    iron_ore: 2,
    coal: 2,
    copper: 2,
    fibres: 4,
    feathers: 2,
    hide: 1,
    rope: 1,
    glass: 2,
    scrap: 4,
    charcoal: 2,
    flint: 2,
    resin: 2,
    plant: 3,
    cloth: 2,
  };
}

export function canCraftRecipe(inv: InventoryMap, recipe: RecipeDef): boolean {
  for (const [k, need] of Object.entries(recipe.inputs)) {
    if (typeof need === 'number' && need > 0) {
      if ((inv[k as MaterialId] ?? 0) < need) return false;
    }
  }
  return true;
}

export function resolveCircleObstacle(
  x: number,
  z: number,
  playerRad: number,
  obsX: number,
  obsZ: number,
  obsRad: number
): { hit: boolean; x: number; z: number } {
  const minDist = playerRad + obsRad;
  const dx = x - obsX;
  const dz = z - obsZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { hit: false, x, z };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 0.0001) {
    return { hit: true, x: obsX + minDist, z: obsZ };
  }
  const nx = dx / dist;
  const nz = dz / dist;
  return {
    hit: true,
    x: obsX + nx * minDist,
    z: obsZ + nz * minDist,
  };
}

export function resolveBoxObstacle(
  x: number,
  z: number,
  playerRad: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): { hit: boolean; x: number; z: number } {
  const closestX = Math.max(minX, Math.min(maxX, x));
  const closestZ = Math.max(minZ, Math.min(maxZ, z));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= playerRad * playerRad) return { hit: false, x, z };

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    return {
      hit: true,
      x: closestX + (dx / dist) * playerRad,
      z: closestZ + (dz / dist) * playerRad,
    };
  }
  // Inside box center fallback: push along shallowest axis
  const leftPen = x - minX;
  const rightPen = maxX - x;
  const topPen = z - minZ;
  const botPen = maxZ - z;
  const m = Math.min(leftPen, rightPen, topPen, botPen);
  if (m === leftPen) return { hit: true, x: minX - playerRad, z };
  if (m === rightPen) return { hit: true, x: maxX + playerRad, z };
  if (m === topPen) return { hit: true, x, z: minZ - playerRad };
  return { hit: true, x, z: maxZ + playerRad };
}

export interface PlacedBuildRef {
  kind: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Computes build snap position and facing angle so Floor tiles snap flush on 4m centers,
 * and Walls / Doors / Windows snap cleanly onto all 4 perimeter edges (±1.9m) of nearby Floors
 * matching rotStep (0 = South +Z edge, 1 = East +X edge, 2 = North -Z edge, 3 = West -X edge)
 * OR closest facing edge if aimed directly from outside!
 */
export function computeBuildSnapPose(
  playerX: number,
  playerZ: number,
  yaw: number,
  activeKind: string,
  rotStep: number,
  placedPieces: readonly PlacedBuildRef[],
  getGroundY: (x: number, z: number) => number
): { x: number; y: number; z: number; rotY: number; snappedToFloor: boolean } {
  const dist = activeKind === 'shack' ? 5.8 : 4.2;
  const rx = playerX - Math.sin(yaw) * dist;
  const rz = playerZ - Math.cos(yaw) * dist;
  const step = ((rotStep % 4) + 4) % 4;
  const rotY = (step * Math.PI) / 2;

  // Find closest existing floor within 4.6m
  let nearestFloor: PlacedBuildRef | null = null;
  let bestFloorDist = 4.6;
  for (const bp of placedPieces) {
    if (bp.kind !== 'floor') continue;
    const d = Math.hypot(rx - bp.x, rz - bp.z);
    if (d < bestFloorDist) {
      bestFloorDist = d;
      nearestFloor = bp;
    }
  }

  if (activeKind === 'floor' || activeKind === 'roof') {
    if (nearestFloor) {
      const fx = Math.round((rx - nearestFloor.x) / 4) * 4 + nearestFloor.x;
      const fz = Math.round((rz - nearestFloor.z) / 4) * 4 + nearestFloor.z;
      const fy = activeKind === 'roof' && Math.hypot(rx - nearestFloor.x, rz - nearestFloor.z) < 2.6
        ? nearestFloor.y
        : getGroundY(fx, fz);
      return { x: fx, y: fy, z: fz, rotY, snappedToFloor: true };
    }
    const sx = Math.round(rx / 2) * 2;
    const sz = Math.round(rz / 2) * 2;
    return { x: sx, y: getGroundY(sx, sz), z: sz, rotY, snappedToFloor: false };
  }

  if ((activeKind === 'wall' || activeKind === 'door' || activeKind === 'window') && nearestFloor) {
    const edgeOffset = 1.92;
    let ex = nearestFloor.x;
    let ez = nearestFloor.z;
    if (step === 0) {
      ez = nearestFloor.z + edgeOffset; // South (+Z) edge
    } else if (step === 1) {
      ex = nearestFloor.x + edgeOffset; // East (+X) edge
    } else if (step === 2) {
      ez = nearestFloor.z - edgeOffset; // North (-Z) edge
    } else {
      ex = nearestFloor.x - edgeOffset; // West (-X) edge
    }
    return { x: ex, y: nearestFloor.y + 0.12, z: ez, rotY, snappedToFloor: true };
  }

  const sx = Math.round(rx / 2) * 2;
  const sz = Math.round(rz / 2) * 2;
  return { x: sx, y: getGroundY(sx, sz), z: sz, rotY, snappedToFloor: false };
}

export function stepFloodWaterLevel(
  currentFlood: number,
  rainIntensity: number,
  stormIntensity: number,
  dt: number
): number {
  const isRaining = rainIntensity > 0.35 || stormIntensity > 0.35;
  const target = isRaining ? Math.min(2.1, rainIntensity * 1.1 + stormIntensity * 1.35) : 0;
  const rate = target > currentFlood ? 0.14 : 0.08;
  return currentFlood + (target - currentFlood) * (1 - Math.exp(-rate * dt));
}

export function computeFoliageWindGain(
  weatherId: string,
  cycloneAmt = 0,
  rainAmt = 0,
  sandAmt = 0,
  blizzardAmt = 0
): number {
  if (weatherId === 'thunderstorm') return 0.95 + Math.min(0.3, cycloneAmt * 0.3);
  if (weatherId === 'rain') return Math.max(0.62, rainAmt * 0.78);
  if (weatherId === 'clouding') return 0.38;
  const stormDust = Math.max(sandAmt, blizzardAmt);
  if (stormDust > 0.45) return Math.min(0.85, stormDust * 0.85);
  return stormDust > 0.2 ? 0.1 : 0.02;
}

export function stepFlashlightBattery(
  isOn: boolean,
  batteryPct: number,
  dt: number,
  drainPerSec = 1.4
): { on: boolean; battery: number; depletedNow: boolean } {
  if (!isOn || batteryPct <= 0) {
    return { on: false, battery: Math.max(0, batteryPct), depletedNow: false };
  }
  const next = Math.max(0, batteryPct - drainPerSec * dt);
  return {
    on: next > 0,
    battery: next,
    depletedNow: next <= 0,
  };
}

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

/**
 * Resolves swept 2D movement across sub-steps <= 0.2m so sprinting players
 * cannot tunnel through thin built walls or protective force fields.
 */
export function resolveSweptBoxCollisions(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  playerRad: number,
  colliders: readonly AabbCollider[],
  playerY = 0
): { x: number; z: number; blocked: boolean } {
  const dx = endX - startX;
  const dz = endZ - startZ;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.18));
  let x = startX;
  let z = startZ;
  let blocked = false;
  const stepX = dx / steps;
  const stepZ = dz / steps;

  for (let s = 0; s < steps; s++) {
    x += stepX;
    z += stepZ;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) {
        if (typeof c.minY === 'number' && typeof c.maxY === 'number') {
          if (playerY + 1.65 <= c.minY || playerY >= c.maxY - 0.1) continue;
        }
        const res = resolveBoxObstacle(x, z, playerRad, c.minX, c.maxX, c.minZ, c.maxZ);
        if (res.hit) {
          blocked = true;
          x = res.x;
          z = res.z;
        }
      }
    }
  }
  return { x, z, blocked };
}

/**
 * Returns X-axis pitch angle (radians) for a gabled A-frame roof panel so
 * the outer edges slope DOWN and the central ridge slopes UP.
 */
export function getGableRoofPanelTilt(panelSide: 'back' | 'front'): number {
  return panelSide === 'back' ? -0.36 : 0.36;
}

/**
 * Converts pointer delta (dx, dy) from radial pizza wheel center to slice index (0..count-1)
 * starting from 12 o'clock (-Y) going clockwise, or -1 if within center deadzone.
 */
export function pickRadialWheelSlice(dx: number, dy: number, count: number, deadzonePx = 24): number {
  if (count <= 0) return -1;
  const r = Math.hypot(dx, dy);
  if (r < deadzonePx) return -1;
  let angle = Math.atan2(dx, -dy);
  if (angle < 0) angle += Math.PI * 2;
  return Math.floor((angle / (Math.PI * 2)) * count) % count;
}

