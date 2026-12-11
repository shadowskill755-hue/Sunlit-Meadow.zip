import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS,
  CRAFT_RECIPES,
  createStarterInventory,
  canCraftRecipe,
  resolveCircleObstacle,
  resolveBoxObstacle,
  computeBuildSnapPose,
  stepFloodWaterLevel,
  computeFoliageWindGain,
  stepFlashlightBattery,
  resolveSweptBoxCollisions,
  getGableRoofPanelTilt,
  pickRadialWheelSlice,
} from './survivalLogic';

test('defines at least 20 distinct collectible materials across categories', () => {
  assert.ok(MATERIALS.length >= 20, `expected >= 20 materials, got ${MATERIALS.length}`);
  const ids = new Set(MATERIALS.map((m) => m.id));
  assert.equal(ids.size, MATERIALS.length);
  for (const required of ['wood', 'stone', 'sticks', 'leaves', 'clay', 'sand', 'iron_ore', 'coal', 'copper', 'fibres', 'feathers', 'hide', 'rope', 'glass', 'scrap', 'charcoal', 'flint', 'resin', 'plant', 'cloth']) {
    assert.ok(ids.has(required as never), `missing material ${required}`);
  }
});

test('crafting recipes validate resource requirements cleanly', () => {
  const inv = createStarterInventory();
  const categories = new Set(CRAFT_RECIPES.map((r) => r.category));
  assert.ok(categories.has('Refining'));
  assert.ok(categories.has('Tools & Gear'));
  assert.ok(categories.has('Weapons & Ammo'));
  assert.ok(categories.has('Survival & Fuel'));
  assert.ok(categories.has('Building'));
  assert.ok(CRAFT_RECIPES.some((r) => r.id === 'craft_battery'));

  const charcoal = CRAFT_RECIPES.find((r) => r.id === 'refine_charcoal')!;
  assert.equal(canCraftRecipe(inv, charcoal), true);

  inv.wood = 0;
  assert.equal(canCraftRecipe(inv, charcoal), false);
});

test('solid circle and box collision resolution slides player cleanly outside obstacle', () => {
  const cRes = resolveCircleObstacle(10.3, 10.0, 0.48, 10.0, 10.0, 0.55);
  assert.equal(cRes.hit, true);
  const distAfter = Math.hypot(cRes.x - 10.0, cRes.z - 10.0);
  assert.ok(distAfter >= 0.48 + 0.55 - 0.001);

  const bRes = resolveBoxObstacle(0.1, 0.0, 0.5, -1, 1, -1, 1);
  assert.equal(bRes.hit, true);
  assert.ok(bRes.x <= -1.49 || bRes.x >= 1.49 || bRes.z <= -1.49 || bRes.z >= 1.49);
});

test('build system rotates and snaps walls cleanly onto all 4 sides of a placed floor', () => {
  const floor = { kind: 'floor', x: 4, y: 14, z: 8 };
  const flatGround = () => 14;
  // Aim near center of floor while cycling rotStep 0, 1, 2, 3 -> front (+Z), right (+X), back (-Z), left (-X)
  const yawFront = Math.atan2(-(floor.x - 4), -(floor.z - 4.2));
  const w0 = computeBuildSnapPose(4, 4.2, yawFront, 'wall', 0, [floor], flatGround);
  const w1 = computeBuildSnapPose(4, 4.2, yawFront, 'wall', 1, [floor], flatGround);
  const w2 = computeBuildSnapPose(4, 4.2, yawFront, 'wall', 2, [floor], flatGround);
  const w3 = computeBuildSnapPose(4, 4.2, yawFront, 'wall', 3, [floor], flatGround);

  assert.equal(w0.snappedToFloor, true);
  assert.equal(w1.snappedToFloor, true);
  assert.equal(w2.snappedToFloor, true);
  assert.equal(w3.snappedToFloor, true);

  // Verify opposite walls sit at distinct sides (~+1.92 vs ~-1.92) and orthogonal angles
  assert.ok(w0.z > floor.z + 1.5);
  assert.ok(w2.z < floor.z - 1.5);
  assert.ok(w1.x > floor.x + 1.5);
  assert.ok(w3.x < floor.x - 1.5);
});

test('flood water accumulates during continuous rain/storm and recedes once clear', () => {
  let flood = 0;
  for (let i = 0; i < 40; i++) flood = stepFloodWaterLevel(flood, 0.9, 0.85, 0.5);
  assert.ok(flood > 1.2, `expected flood to rise, got ${flood}`);
  const peak = flood;
  for (let i = 0; i < 60; i++) flood = stepFloodWaterLevel(flood, 0, 0, 0.5);
  assert.ok(flood < peak * 0.4, `expected flood to drain after storm, got ${flood}`);
});

test('foliage wind remains calm during clear weather and surges only during storms', () => {
  const clearCalm = computeFoliageWindGain('clear', 0, 0, 0, 0);
  const rainGain = computeFoliageWindGain('rain', 0, 0.65, 0, 0);
  const stormGain = computeFoliageWindGain('thunderstorm', 0.95, 1.0, 0, 0);
  assert.ok(clearCalm <= 0.05, `expected calm clear wind <= 0.05, got ${clearCalm}`);
  assert.ok(rainGain >= 0.55, `expected strong rain sway, got ${rainGain}`);
  assert.ok(stormGain >= 1.1, `expected intense thunderstorm sway, got ${stormGain}`);
});

test('flashlight drains battery only when on and switches off at 0%', () => {
  const idle = stepFlashlightBattery(false, 80, 5.0);
  assert.equal(idle.on, false);
  assert.equal(idle.battery, 80);

  const mid = stepFlashlightBattery(true, 10, 2.0, 2.0);
  assert.equal(mid.on, true);
  assert.equal(mid.battery, 6);
  assert.equal(mid.depletedNow, false);

  const dead = stepFlashlightBattery(true, 3, 2.0, 2.0);
  assert.equal(dead.on, false);
  assert.equal(dead.battery, 0);
  assert.equal(dead.depletedNow, true);
});

test('swept wall collision blocks fast sprint from tunneling through a thin wall', () => {
  const thinWall = [{ minX: -2, maxX: 2, minZ: -0.32, maxZ: 0.32 }];
  // Try sprinting from z = 0.85 to z = -1.1 in a single high-speed step
  const res = resolveSweptBoxCollisions(0, 0.85, 0, -1.1, 0.45, thinWall);
  assert.equal(res.blocked, true);
  assert.ok(res.z >= 0.76, `expected player stopped on +Z side >= 0.76, got ${res.z}`);
});

test('gabled A-frame roof panel tilts raise the center peak and lower outer eaves', () => {
  // For z < 0 panel, negative X rotation lifts +Z (center ridge) and lowers -Z (outer eave)
  assert.ok(getGableRoofPanelTilt('back') < 0);
  assert.ok(getGableRoofPanelTilt('front') > 0);
});

test('radial pizza wheel slice selector maps center deadzone and clockwise slices accurately', () => {
  assert.equal(pickRadialWheelSlice(5, -5, 6, 24), -1);
  assert.equal(pickRadialWheelSlice(0, -80, 6, 24), 0); // top (12 o'clock)
  assert.equal(pickRadialWheelSlice(80, 0, 6, 24), 1);  // ~3 o'clock -> slice 1
  assert.equal(pickRadialWheelSlice(0, 80, 6, 24), 3);  // bottom (6 o'clock) -> slice 3
  assert.equal(pickRadialWheelSlice(-80, 0, 6, 24), 4); // ~9 o'clock -> slice 4
});

