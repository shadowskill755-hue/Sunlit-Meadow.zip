import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CABIN_CONFIG,
  HERO_BUSH_CONFIG,
  SPAWN_CONFIG,
  WATER_LEVEL,
  WATERFALL_CONFIG,
  classifyTerrainBiome,
  getHeight,
  getPathWeight,
  getRiverCenter,
  getSlope,
  getTerrainVertexColor,
} from './terrain';

test('cabin clearing forms a flat level plateau around cabin coordinates', () => {
  const centerY = getHeight(CABIN_CONFIG.x, CABIN_CONFIG.z);
  assert.ok(Math.abs(centerY - CABIN_CONFIG.groundY) < 0.05);

  const offsets = [
    [4, 0],
    [-4, 0],
    [0, 4],
    [0, -4],
  ];
  for (const [dx, dz] of offsets) {
    const h = getHeight(CABIN_CONFIG.x + dx, CABIN_CONFIG.z + dz);
    assert.ok(Math.abs(h - CABIN_CONFIG.groundY) < 0.08, `expected flat plateau at (${dx},${dz}), got ${h}`);
  }
});

test('waterfall forms an actual cliff drop from upper stream to plunge pool', () => {
  const upperLipY = getHeight(WATERFALL_CONFIG.cliffX + 4, WATERFALL_CONFIG.centerZ);
  const plungePoolY = getHeight(WATERFALL_CONFIG.poolX, WATERFALL_CONFIG.centerZ);

  assert.ok(upperLipY > 34, `upper waterfall lip should be elevated, got ${upperLipY}`);
  assert.ok(plungePoolY < WATER_LEVEL, `plunge pool bed should be below water level, got ${plungePoolY}`);
  assert.ok(upperLipY - plungePoolY > 25, 'waterfall drop should be at least 25m');
});

test('flanking cliff shoulders rise above the waterfall stream channel', () => {
  const streamLipY = getHeight(WATERFALL_CONFIG.cliffX + 3, WATERFALL_CONFIG.centerZ);
  const northShoulderY = getHeight(WATERFALL_CONFIG.cliffX + 3, WATERFALL_CONFIG.centerZ - 14);
  const southShoulderY = getHeight(WATERFALL_CONFIG.cliffX + 3, WATERFALL_CONFIG.centerZ + 14);

  assert.ok(northShoulderY > streamLipY + 4, `north cliff shoulder (${northShoulderY}) should frame stream (${streamLipY})`);
  assert.ok(southShoulderY > streamLipY + 4, `south cliff shoulder (${southShoulderY}) should frame stream (${streamLipY})`);
});

test('player spawn sits on dry walkable ground outside water and cabin walls', () => {
  const spawnY = getHeight(SPAWN_CONFIG.x, SPAWN_CONFIG.z);
  const slope = getSlope(SPAWN_CONFIG.x, SPAWN_CONFIG.z);
  assert.ok(spawnY > WATER_LEVEL + 2, `spawn should be well above water level (${spawnY})`);
  assert.ok(slope < 0.35, `spawn ground should be gentle, got slope ${slope}`);

  const distToCabin = Math.hypot(SPAWN_CONFIG.x - CABIN_CONFIG.x, SPAWN_CONFIG.z - CABIN_CONFIG.z);
  assert.ok(distToCabin > 10, 'spawn should be in open courtyard outside cabin walls');
});

test('footpath connects cabin porch toward meadow overlook and river stays below banks', () => {
  assert.ok(getPathWeight(-10, -4) > 0.3, 'spawn should be near or on footpath');
  const riverZ = getRiverCenter(10);
  const bedY = getHeight(10, riverZ);
  const bankY = getHeight(10, riverZ + 22);
  assert.ok(bedY < WATER_LEVEL - 1, `riverbed (${bedY}) should be submerged under water (${WATER_LEVEL})`);
  assert.ok(bankY > WATER_LEVEL + 1.5, `riverbank (${bankY}) should rise cleanly above water`);
});

test('biome classification and vertex colors cover meadow, cliff, path, and riverbed', () => {
  assert.equal(classifyTerrainBiome(HERO_BUSH_CONFIG.x, HERO_BUSH_CONFIG.z, 14.2, 0.1), 'meadow');
  assert.equal(classifyTerrainBiome(WATERFALL_CONFIG.cliffX, WATERFALL_CONFIG.centerZ + 12, 26, 0.85), 'cliff');
  assert.equal(classifyTerrainBiome(10, getRiverCenter(10), WATER_LEVEL - 2, 0.1), 'riverbed');

  const [r, g, b] = getTerrainVertexColor(HERO_BUSH_CONFIG.x, HERO_BUSH_CONFIG.z, 14.2, 0.05);
  assert.ok(g >= r * 0.7 && g > b, 'meadow tint should favor warm green over blue');
});
