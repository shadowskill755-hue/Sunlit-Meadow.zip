import * as THREE from 'three';
import {
  CABIN_CONFIG,
  CHUNK_SEGMENTS,
  CHUNK_SIZE,
  HERO_BUSH_CONFIG,
  SPAWN_CONFIG,
  VIEW_CHUNKS,
  WATER_LEVEL,
  WATERFALL_CONFIG,
  getHeight,
  getPathWeight,
  getRiverCenter,
  getSlope,
  getTerrainVertexColor,
  hash2i,
} from './terrain';
import type { FoliageAssets } from './foliage';
import type { WorldTextures } from './textures';

export interface ChunkManager {
  update: (playerX: number, playerZ: number) => void;
  setDenseFoliage: (dense: boolean) => void;
  dispose: () => void;
}

export function createChunkManager(
  scene: THREE.Scene,
  textures: WorldTextures,
  foliage: FoliageAssets
): ChunkManager {
  const chunks = new Map<string, THREE.Group>();
  let denseFoliage = true;
  let lastCx = -9999;
  let lastCz = -9999;

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.groundAlbedo,
    bumpMap: textures.groundBump,
    bumpScale: 0.18,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Blend steep slopes smoothly from meadow grass texture into striated granite cliff rock
  terrainMat.onBeforeCompile = (shader) => {
    shader.vertexShader = `
      varying vec3 vWorldPos;
      varying float vWorldUp;
    ` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vWorldUp = normalize(mat3(modelMatrix) * objectNormal).y;
      `
    );
    shader.fragmentShader = `
      varying vec3 vWorldPos;
      varying float vWorldUp;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float cliffMask = smoothstep(0.86, 0.62, vWorldUp);
      if (cliffMask > 0.01) {
        float strata = sin(vWorldPos.y * 0.48 + sin(vWorldPos.z * 0.14) * 1.4) * 0.045;
        float grain = sin(vWorldPos.x * 0.7 + vWorldPos.z * 0.9) * 0.03;
        vec3 rockCol = vec3(0.42 + strata + grain, 0.41 + strata + grain, 0.40 + strata);
        diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, cliffMask);
      }
      `
    );
  };

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const isClearingZone = (wx: number, wz: number, includePath: boolean): boolean => {
    // Keep cabin footprint clear
    if (Math.hypot(wx - CABIN_CONFIG.x, wz - CABIN_CONFIG.z) < 9.5) return true;
    // Keep hero bush spot clear of overlapping trees/other bushes
    if (Math.hypot(wx - HERO_BUSH_CONFIG.x, wz - HERO_BUSH_CONFIG.z) < 4.5) return true;
    // Keep spawn courtyard sightline open toward hero bush and waterfall
    if (Math.hypot(wx - SPAWN_CONFIG.x, wz - SPAWN_CONFIG.z) < 5.5) return true;
    // Keep waterfall plunge pool and cascade sightline unobstructed
    if (Math.hypot(wx - WATERFALL_CONFIG.poolX, wz - WATERFALL_CONFIG.centerZ) < 15.5) return true;
    if (wx > -6 && wx < 64 && Math.abs(wz - (10 + (wx + 6) * 0.2)) < 9.0) return true;
    // Keep river channel clear
    if (wx < 64 && Math.abs(wz - getRiverCenter(wx)) < 11.5) return true;
    // Keep upper stream channel clear
    if (wx >= 64 && Math.abs(wz - WATERFALL_CONFIG.centerZ) < 9.0) return true;
    if (includePath && getPathWeight(wx, wz) > 0.42) return true;
    return false;
  };

  const buildChunk = (cx: number, cz: number) => {
    const key = `${cx},${cz}`;
    if (chunks.has(key)) return;

    const group = new THREE.Group();
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;
    group.position.set(originX, 0, originZ);

    // 1. Sculpted Textured Terrain Mesh
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGMENTS, CHUNK_SEGMENTS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = lx + originX;
      const wz = lz + originZ;
      const y = getHeight(wx, wz);
      pos.setY(i, y);

      const slope = getSlope(wx, wz);
      const [r, g, b] = getTerrainVertexColor(wx, wz, y, slope);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // 2. Stylized Deciduous Trees
    const maxTrees = denseFoliage ? 15 : 9;
    const trunkMesh = new THREE.InstancedMesh(foliage.trunkGeo, foliage.trunkMat, maxTrees);
    const crownMesh = new THREE.InstancedMesh(foliage.crownGeo, foliage.bushMat, maxTrees);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;

    let treeIdx = 0;
    for (let i = 0; i < maxTrees * 2 && treeIdx < maxTrees; i++) {
      const rx = (hash2i(cx * 131 + i * 7, cz * 197 + i * 3) - 0.5) * (CHUNK_SIZE - 8);
      const rz = (hash2i(cx * 211 + i * 5, cz * 151 + i * 11) - 0.5) * (CHUNK_SIZE - 8);
      const wx = originX + rx;
      const wz = originZ + rz;

      if (isClearingZone(wx, wz, true)) continue;
      // Also leave central meadow sunny around hero bush
      if (Math.hypot(wx - 4, wz - 6) < 16) continue;

      const y = getHeight(wx, wz);
      const slope = getSlope(wx, wz);
      if (y < WATER_LEVEL + 1.2 || slope > 0.5) continue;

      const s = 0.85 + hash2i(i + cx * 19, cz * 23) * 0.55;
      dummy.position.set(rx, y - 0.15, rz);
      dummy.rotation.set(
        (hash2i(i, 3) - 0.5) * 0.06,
        hash2i(i, cx + cz) * Math.PI * 2,
        (hash2i(i, 5) - 0.5) * 0.06
      );
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(treeIdx, dummy.matrix);
      crownMesh.setMatrixAt(treeIdx, dummy.matrix);

      // Subtle warm-sunlit vs deep-emerald crown tint
      const hue = 0.25 + (hash2i(i, cx * 7) - 0.5) * 0.05;
      const light = 0.78 + hash2i(i, cz * 11) * 0.22;
      tint.setHSL(hue, 0.52, light * 0.68);
      crownMesh.setColorAt(treeIdx, tint);
      treeIdx++;
    }
    trunkMesh.count = treeIdx;
    crownMesh.count = treeIdx;
    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    crownMesh.computeBoundingSphere();
    if (treeIdx > 0) {
      group.add(trunkMesh);
      group.add(crownMesh);
    } else {
      trunkMesh.dispose();
      crownMesh.dispose();
    }

    // 3. Lush Volumetric Leafy Bushes
    const maxBushes = denseFoliage ? 18 : 10;
    const bushCanopy = new THREE.InstancedMesh(foliage.bushCanopyGeo, foliage.bushMat, maxBushes);
    const bushCore = new THREE.InstancedMesh(foliage.bushCoreGeo, foliage.bushCoreMat, maxBushes);
    bushCanopy.castShadow = true;
    bushCanopy.receiveShadow = true;

    let bushIdx = 0;
    for (let i = 0; i < maxBushes * 2 && bushIdx < maxBushes; i++) {
      const rx = (hash2i(cx * 313 + i * 9, cz * 241 + i * 5) - 0.5) * (CHUNK_SIZE - 4);
      const rz = (hash2i(cx * 179 + i * 13, cz * 353 + i * 7) - 0.5) * (CHUNK_SIZE - 4);
      const wx = originX + rx;
      const wz = originZ + rz;

      if (Math.hypot(wx - CABIN_CONFIG.x, wz - CABIN_CONFIG.z) < 8.5) continue;
      if (Math.hypot(wx - HERO_BUSH_CONFIG.x, wz - HERO_BUSH_CONFIG.z) < 5.0) continue;
      if (Math.hypot(wx - SPAWN_CONFIG.x, wz - SPAWN_CONFIG.z) < 4.5) continue;
      if (getPathWeight(wx, wz) > 0.38) continue;
      if (wx < 64 && Math.abs(wz - getRiverCenter(wx)) < 10.5) continue;

      const y = getHeight(wx, wz);
      const slope = getSlope(wx, wz);
      if (y < WATER_LEVEL + 0.6 || slope > 0.55) continue;

      const s = 0.8 + hash2i(i * 3, cx + cz * 5) * 0.75;
      dummy.position.set(rx, y - 0.08, rz);
      dummy.rotation.set(0, hash2i(i, cx * 11) * Math.PI * 2, 0);
      dummy.scale.set(s * 1.15, s * 0.95, s * 1.15);
      dummy.updateMatrix();
      bushCanopy.setMatrixAt(bushIdx, dummy.matrix);
      bushCore.setMatrixAt(bushIdx, dummy.matrix);

      tint.setHSL(0.25 + (hash2i(i, 99) - 0.5) * 0.04, 0.58, 0.58 + hash2i(i, 41) * 0.18);
      bushCanopy.setColorAt(bushIdx, tint);
      bushIdx++;
    }
    bushCanopy.count = bushIdx;
    bushCore.count = bushIdx;
    bushCanopy.instanceMatrix.needsUpdate = true;
    bushCore.instanceMatrix.needsUpdate = true;
    if (bushCanopy.instanceColor) bushCanopy.instanceColor.needsUpdate = true;
    bushCanopy.computeBoundingSphere();
    bushCore.computeBoundingSphere();
    if (bushIdx > 0) {
      group.add(bushCore);
      group.add(bushCanopy);
    } else {
      bushCore.dispose();
      bushCanopy.dispose();
    }

    // 4. Dense Swaying Grass Tufts (grounded in terrain, zero floating ovals)
    const maxGrass = denseFoliage ? 1050 : 480;
    const grassMesh = new THREE.InstancedMesh(foliage.grassGeo, foliage.grassMat, maxGrass);
    grassMesh.receiveShadow = true;

    let grassIdx = 0;
    for (let i = 0; i < maxGrass * 1.6 && grassIdx < maxGrass; i++) {
      const rx = (hash2i(cx * 503 + i * 17, cz * 607 + i * 13) - 0.5) * (CHUNK_SIZE - 1);
      const rz = (hash2i(cx * 709 + i * 19, cz * 811 + i * 23) - 0.5) * (CHUNK_SIZE - 1);
      const wx = originX + rx;
      const wz = originZ + rz;

      if (Math.hypot(wx - CABIN_CONFIG.x, wz - CABIN_CONFIG.z) < 7.2) continue;
      if (getPathWeight(wx, wz) > 0.45) continue;

      const y = getHeight(wx, wz);
      const slope = getSlope(wx, wz);
      if (y < WATER_LEVEL + 0.55 || slope > 0.46) continue;

      const s = 0.72 + hash2i(i, cx * 3 + cz) * 0.68;
      dummy.position.set(rx, y, rz);
      dummy.rotation.set(0, hash2i(i, cz * 7) * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.88 + hash2i(i, 77) * 0.42), s);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(grassIdx, dummy.matrix);

      // Blend from sunlit chartreuse to emerald meadow grass
      const n = hash2i(wx * 2, wz * 2);
      tint.setRGB(0.68 + n * 0.2, 0.85 + n * 0.14, 0.54 + n * 0.12);
      grassMesh.setColorAt(grassIdx, tint);
      grassIdx++;
    }
    grassMesh.count = grassIdx;
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    if (grassIdx > 0) {
      group.add(grassMesh);
    } else {
      grassMesh.dispose();
    }

    // 5. Scattered Meadow Boulders
    const maxRocks = 6;
    const rockMesh = new THREE.InstancedMesh(foliage.boulderGeo, foliage.boulderMat, maxRocks);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    let rockIdx = 0;
    for (let i = 0; i < maxRocks * 2 && rockIdx < maxRocks; i++) {
      const rx = (hash2i(cx * 911 + i * 29, cz * 431 + i * 31) - 0.5) * (CHUNK_SIZE - 8);
      const rz = (hash2i(cx * 467 + i * 37, cz * 977 + i * 41) - 0.5) * (CHUNK_SIZE - 8);
      const wx = originX + rx;
      const wz = originZ + rz;

      if (isClearingZone(wx, wz, true)) continue;
      const y = getHeight(wx, wz);
      const slope = getSlope(wx, wz);
      if (y < WATER_LEVEL + 0.5 || slope > 0.65) continue;

      const rs = 1.0 + hash2i(i, cx + 19) * 1.6;
      dummy.position.set(rx, y + rs * 0.18, rz);
      dummy.rotation.set(0, hash2i(i, cz + 29) * Math.PI * 2, 0);
      dummy.scale.set(rs * 1.2, rs * 0.75, rs);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(rockIdx, dummy.matrix);
      rockIdx++;
    }
    rockMesh.count = rockIdx;
    rockMesh.instanceMatrix.needsUpdate = true;
    rockMesh.computeBoundingSphere();
    if (rockIdx > 0) {
      group.add(rockMesh);
    } else {
      rockMesh.dispose();
    }

    scene.add(group);
    chunks.set(key, group);
  };

  const unloadChunk = (key: string) => {
    const group = chunks.get(key);
    if (!group) return;
    scene.remove(group);
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        // Only dispose per-chunk terrain geometry and InstancedMesh wrappers, not shared foliage geometries
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        } else if (obj.material === terrainMat) {
          obj.geometry.dispose();
        }
      }
    });
    chunks.delete(key);
  };

  const rebuildAll = (px: number, pz: number) => {
    for (const key of Array.from(chunks.keys())) {
      unloadChunk(key);
    }
    lastCx = -9999;
    lastCz = -9999;
    update(px, pz);
  };

  const update = (playerX: number, playerZ: number) => {
    const pcx = Math.round(playerX / CHUNK_SIZE);
    const pcz = Math.round(playerZ / CHUNK_SIZE);
    if (pcx === lastCx && pcz === lastCz) return;
    lastCx = pcx;
    lastCz = pcz;

    for (let x = pcx - VIEW_CHUNKS; x <= pcx + VIEW_CHUNKS; x++) {
      for (let z = pcz - VIEW_CHUNKS; z <= pcz + VIEW_CHUNKS; z++) {
        buildChunk(x, z);
      }
    }

    for (const key of Array.from(chunks.keys())) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - pcx) > VIEW_CHUNKS + 1 || Math.abs(cz - pcz) > VIEW_CHUNKS + 1) {
        unloadChunk(key);
      }
    }
  };

  return {
    update,
    setDenseFoliage: (dense: boolean) => {
      if (denseFoliage === dense) return;
      denseFoliage = dense;
      rebuildAll(lastCx * CHUNK_SIZE, lastCz * CHUNK_SIZE);
    },
    dispose: () => {
      for (const key of Array.from(chunks.keys())) {
        unloadChunk(key);
      }
      terrainMat.dispose();
    },
  };
}
