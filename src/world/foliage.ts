import * as THREE from 'three';
import { HERO_BUSH_CONFIG, WATER_LEVEL, getHeight, getSlope, hash2i } from './terrain';
import type { WorldTextures } from './textures';

/**
 * Builds a 3-plane crossed grass tuft geometry with 3 vertical segments per blade card
 * so wind displacement bends the tips smoothly while roots stay anchored (-0.08m into ground).
 */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const planes = 3;
  const segY = 3;
  const width = 1.05;
  const height = 0.92;
  const yMin = -0.08;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vertOffset = 0;

  for (let p = 0; p < planes; p++) {
    const angle = (p / planes) * Math.PI + (p === 1 ? 0.15 : 0);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    for (let iy = 0; iy <= segY; iy++) {
      const ty = iy / segY;
      const y = yMin + ty * height;
      // Slight natural flare outward near top
      const halfW = (width * 0.5) * (0.92 + ty * 0.14);

      for (let ix = 0; ix <= 1; ix++) {
        const tx = ix;
        const localX = (tx - 0.5) * 2 * halfW;
        // Slight curve perpendicular to plane for fullness
        const curveZ = ty * ty * (p % 2 === 0 ? 0.12 : -0.1);

        const px = localX * cosA - curveZ * sinA;
        const pz = localX * sinA + curveZ * cosA;

        positions.push(px, y, pz);
        // Upward-biased normals so grass blends smoothly with terrain lighting without harsh dark backsides
        normals.push(-sinA * 0.25, 0.94, cosA * 0.25);
        uvs.push(tx, ty);
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      const row0 = vertOffset + iy * 2;
      const row1 = vertOffset + (iy + 1) * 2;
      indices.push(row0, row0 + 1, row1);
      indices.push(row0 + 1, row1 + 1, row1);
    }

    vertOffset += (segY + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a single volumetric leafy bush cluster (crossed radial leaf-cluster cards)
 * for crisp botanical silhouette & rich interior shadow depth like Image 1.
 */
export function createBushCanopyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addCard = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    size: number
  ) => {
    const euler = new THREE.Euler(rx, ry, rz);
    const quat = new THREE.Quaternion().setFromEuler(euler);
    const half = size * 0.5;
    const corners = [
      new THREE.Vector3(-half, -half, 0),
      new THREE.Vector3(half, -half, 0),
      new THREE.Vector3(-half, half, 0),
      new THREE.Vector3(half, half, 0),
    ];
    const normal = new THREE.Vector3(0, 0.65, 0.75).normalize().applyQuaternion(quat);

    for (let i = 0; i < 4; i++) {
      const v = corners[i].clone().applyQuaternion(quat);
      positions.push(cx + v.x, cy + v.y, cz + v.z);
      // Outward/upward soft normal for lush sunlight wrap
      const outN = new THREE.Vector3(cx + v.x, cy + v.y + 0.5, cz + v.z).normalize().lerp(normal, 0.35);
      normals.push(outN.x, outN.y, outN.z);
    }
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(
      vertOffset,
      vertOffset + 1,
      vertOffset + 2,
      vertOffset + 1,
      vertOffset + 3,
      vertOffset + 2
    );
    vertOffset += 4;
  };

  // Ring of 10 angled outer cards around dome + 6 lower skirt cards + 5 upper crown cards + 3 inner volume cards
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 0.54;
    addCard(
      Math.cos(a) * r,
      0.58 + (i % 2) * 0.14,
      Math.sin(a) * r,
      (i % 2 === 0 ? 0.35 : -0.3) + 0.25,
      a + Math.PI * 0.5,
      (i % 3 - 1) * 0.22,
      1.5
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const r = 0.62;
    addCard(Math.cos(a) * r, 0.34, Math.sin(a) * r, 0.45, a + Math.PI * 0.5, 0, 1.35);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const r = 0.28;
    addCard(Math.cos(a) * r, 1.02, Math.sin(a) * r, -0.55, a, 0.15, 1.3);
  }
  addCard(0, 1.18, 0, -Math.PI * 0.42, 0.2, 0, 1.25);
  addCard(0, 0.65, 0, 0.1, 0.8, 0, 1.5);
  addCard(0, 0.65, 0, 0.1, 2.35, 0, 1.5);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a stylized gnarled deciduous tree trunk + 3 forks in a single merged BufferGeometry
 * so it can be instanced cleanly in one draw call per chunk.
 */
export function createTreeTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const mainTrunk = new THREE.CylinderGeometry(0.28, 0.52, 4.4, 7);
  mainTrunk.translate(0, 2.1, 0);
  parts.push(mainTrunk);

  const branchAngles = [0.2, 2.3, 4.4];
  for (let i = 0; i < branchAngles.length; i++) {
    const a = branchAngles[i];
    const b = new THREE.CylinderGeometry(0.11, 0.23, 2.5, 5);
    b.translate(0, 1.25, 0);
    b.rotateZ(0.55);
    b.rotateY(a);
    b.translate(0, 3.3 + i * 0.2, 0);
    parts.push(b);
  }

  // Root flare collar
  const rootFlare = new THREE.CylinderGeometry(0.46, 0.72, 0.75, 7);
  rootFlare.translate(0, 0.25, 0);
  parts.push(rootFlare);

  return mergeGeometriesSimple(parts);
}

/**
 * Builds a multi-cluster fluffy tree crown of leaf cards (7 sub-clusters)
 * matching the warm deciduous trees in Image 1.
 */
export function createTreeCrownGeometry(): THREE.BufferGeometry {
  const baseCluster = createBushCanopyGeometry();
  const clusterOffsets: Array<[number, number, number, number]> = [
    [0, 5.9, 0, 1.85],
    [1.45, 5.1, 0.65, 1.45],
    [-1.4, 5.2, 0.75, 1.4],
    [0.55, 5.0, -1.45, 1.45],
    [-0.9, 5.4, -1.1, 1.35],
    [0.85, 6.45, -0.35, 1.25],
    [-0.65, 6.35, 0.55, 1.25],
  ];

  const cloned: THREE.BufferGeometry[] = [];
  for (let i = 0; i < clusterOffsets.length; i++) {
    const [ox, oy, oz, scale] = clusterOffsets[i];
    const g = baseCluster.clone();
    g.rotateY(i * 1.1);
    g.scale(scale, scale * 0.85, scale);
    g.translate(ox, oy - 0.6 * scale, oz);
    cloned.push(g);
  }
  baseCluster.dispose();
  return mergeGeometriesSimple(cloned);
}

export function createBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  const colors: number[] = [];

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n = hash2i(Math.round(x * 100 + 50), Math.round(z * 100 + y * 37));
    const factor = 0.82 + n * 0.34;
    x *= factor * 1.15;
    y *= factor * 0.78;
    z *= factor;
    if (y < -0.35) y = -0.35; // flat bottom for natural grounding
    pos.setXYZ(i, x, y, z);

    // Warm weathered taupe-slate rock shading (no chalky white blowouts)
    const topBlend = THREE.MathUtils.clamp((y + 0.4) / 1.1, 0, 1);
    const r = THREE.MathUtils.lerp(0.24, 0.44, topBlend);
    const g = THREE.MathUtils.lerp(0.26, 0.43, topBlend);
    const b = THREE.MathUtils.lerp(0.26, 0.41, topBlend);
    colors.push(r, g, b);
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function mergeGeometriesSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;

    positions.set(pos.array as Float32Array, vCursor * 3);
    if (norm) normals.set(norm.array as Float32Array, vCursor * 3);
    if (uv) uvs.set(uv.array as Float32Array, vCursor * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iCursor + k] = idxArr[k] + vCursor;
      }
      iCursor += idxArr.length;
    } else {
      for (let k = 0; k < pos.count; k++) {
        indices[iCursor + k] = vCursor + k;
      }
      iCursor += pos.count;
    }

    vCursor += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

export interface FoliageAssets {
  grassGeo: THREE.BufferGeometry;
  grassMat: THREE.MeshStandardMaterial;
  bushCanopyGeo: THREE.BufferGeometry;
  bushCoreGeo: THREE.BufferGeometry;
  bushMat: THREE.MeshStandardMaterial;
  bushCoreMat: THREE.MeshStandardMaterial;
  trunkGeo: THREE.BufferGeometry;
  trunkMat: THREE.MeshStandardMaterial;
  crownGeo: THREE.BufferGeometry;
  boulderGeo: THREE.BufferGeometry;
  boulderMat: THREE.MeshStandardMaterial;
  updateWind: (time: number) => void;
  dispose: () => void;
}

export function createFoliageAssets(textures: WorldTextures): FoliageAssets {
  const windUniform = { value: 0 };

  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassTuft,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  });

  // Gentle wind ripple shader on grass tips
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniform;
    shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float tipWeight = clamp(position.y / 0.92, 0.0, 1.0);
      tipWeight = tipWeight * tipWeight;
      vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instOrigin = instanceMatrix * instOrigin;
      #endif
      float wave = sin(instOrigin.x * 0.22 + instOrigin.z * 0.17 + uTime * 2.3) * 0.16
                 + cos(instOrigin.x * 0.45 - instOrigin.z * 0.35 + uTime * 3.6) * 0.05;
      transformed.x += wave * tipWeight;
      transformed.z += wave * 0.45 * tipWeight;
      `
    );
  };

  const bushCanopyGeo = createBushCanopyGeometry();
  const bushCoreGeo = new THREE.SphereGeometry(0.42, 8, 6);
  bushCoreGeo.scale(1.0, 0.85, 1.0);
  bushCoreGeo.translate(0, 0.52, 0);

  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.leafCluster,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
  });

  // Subtle leaf rustle on bush & tree cards
  bushMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniform;
    shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float rustle = sin(position.x * 2.1 + position.y * 1.7 + uTime * 2.6) * 0.035;
      transformed.x += rustle;
      transformed.z += rustle * 0.6;
      `
    );
  };

  const bushCoreMat = new THREE.MeshStandardMaterial({
    color: 0x0f4915,
    roughness: 0.95,
    metalness: 0.0,
  });

  const trunkGeo = createTreeTrunkGeometry();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bark,
    roughness: 0.92,
    metalness: 0.0,
  });

  const crownGeo = createTreeCrownGeometry();

  const boulderGeo = createBoulderGeometry();
  const boulderMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });

  return {
    grassGeo,
    grassMat,
    bushCanopyGeo,
    bushCoreGeo,
    bushMat,
    bushCoreMat,
    trunkGeo,
    trunkMat,
    crownGeo,
    boulderGeo,
    boulderMat,
    updateWind: (time: number) => {
      windUniform.value = time;
    },
    dispose: () => {
      grassGeo.dispose();
      grassMat.dispose();
      bushCanopyGeo.dispose();
      bushCoreGeo.dispose();
      bushMat.dispose();
      bushCoreMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      crownGeo.dispose();
      boulderGeo.dispose();
      boulderMat.dispose();
    },
  };
}

/**
 * Builds the lush centerpiece Hero Bush (matching Image 1's iconic foreground bush + contact shadow + grass ring)
 * plus surrounding scenic boulders and meadow vignette props.
 */
export function createHeroMeadowVignette(
  assets: FoliageAssets,
  textures: WorldTextures
): { group: THREE.Group; update: (time: number) => void; dispose: () => void } {
  const group = new THREE.Group();

  // 1. Hero Bush at (HERO_BUSH_CONFIG.x, HERO_BUSH_CONFIG.z)
  const hx = HERO_BUSH_CONFIG.x;
  const hz = HERO_BUSH_CONFIG.z;
  const hy = getHeight(hx, hz);

  const heroBush = new THREE.Group();
  heroBush.position.set(hx, hy, hz);

  const core = new THREE.Mesh(assets.bushCoreGeo, assets.bushCoreMat);
  core.scale.setScalar(2.35);
  heroBush.add(core);

  const outerCanopy = new THREE.Mesh(assets.bushCanopyGeo, assets.bushMat);
  outerCanopy.scale.set(2.55, 2.35, 2.55);
  outerCanopy.castShadow = true;
  outerCanopy.receiveShadow = true;
  heroBush.add(outerCanopy);

  const innerCanopy = new THREE.Mesh(assets.bushCanopyGeo, assets.bushMat);
  innerCanopy.scale.set(1.95, 1.9, 1.95);
  innerCanopy.rotation.y = 0.85;
  heroBush.add(innerCanopy);

  // Ground contact shadow under Hero Bush
  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(3.8, 24),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  heroBush.add(shadowPlane);

  group.add(heroBush);

  // Lush tall grass collar right around the Hero Bush base (like Image 1)
  const ringCount = 76;
  const heroGrass = new THREE.InstancedMesh(assets.grassGeo, assets.grassMat, ringCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2 + (hash2i(i, 7) - 0.5) * 0.25;
    const r = 1.6 + hash2i(i, 13) * 2.8;
    const gx = hx + Math.cos(a) * r;
    const gz = hz + Math.sin(a) * r;
    const gy = getHeight(gx, gz);
    dummy.position.set(gx, gy, gz);
    dummy.rotation.y = hash2i(i, 19) * Math.PI * 2;
    const s = 0.9 + hash2i(i, 29) * 0.65;
    dummy.scale.set(s, s * 1.12, s);
    dummy.updateMatrix();
    heroGrass.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.25 + (hash2i(i, 31) - 0.5) * 0.04, 0.72, 0.44 + hash2i(i, 37) * 0.12);
    heroGrass.setColorAt(i, color);
  }
  heroGrass.instanceMatrix.needsUpdate = true;
  if (heroGrass.instanceColor) heroGrass.instanceColor.needsUpdate = true;
  heroGrass.computeBoundingSphere();
  group.add(heroGrass);

  // 2. Sculpted Meadow Boulders (matching Image 1's warm weathered rocks)
  const rockSpots: Array<[number, number, number, number]> = [
    [-2.5, 13.5, 2.3, 0.4],
    [13.5, 6.2, 1.85, 1.2],
    [22.0, -7.5, 2.7, 2.1],
    [-16.0, 9.0, 1.9, 0.9],
    [35.0, 16.5, 2.4, 1.8],
    [43.0, 29.0, 3.1, 0.5],
  ];
  for (const [rx, rz, rs, rot] of rockSpots) {
    const ry = getHeight(rx, rz);
    if (ry < WATER_LEVEL + 0.5 || getSlope(rx, rz) > 0.6) continue;
    const rock = new THREE.Mesh(assets.boulderGeo, assets.boulderMat);
    rock.position.set(rx, ry + rs * 0.2, rz);
    rock.rotation.y = rot;
    rock.scale.set(rs * 1.15, rs * 0.75, rs);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 3. Drifting Sunlit Wind Leaves (like the floating green leaves in Image 1!)
  const leafCount = 85;
  const leafGeo = new THREE.PlaneGeometry(0.44, 0.24, 2, 1);
  // Slight organic curl on the drifting leaf
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    lPos.setZ(i, Math.abs(lx) * 0.22);
  }
  leafGeo.computeVertexNormals();

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.singleLeaf,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.0,
  });

  const driftingLeaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  driftingLeaves.frustumCulled = false;

  interface LeafParticle {
    x: number;
    y: number;
    z: number;
    speedX: number;
    speedZ: number;
    phase: number;
    amp: number;
    scale: number;
  }

  const leafData: LeafParticle[] = [];
  for (let i = 0; i < leafCount; i++) {
    const spread = i < 24 ? 14 : 52;
    const cx = i < 24 ? hx : 12;
    const cz = i < 24 ? hz : 8;
    const px = cx + (hash2i(i, 201) - 0.5) * spread * 2;
    const pz = cz + (hash2i(i, 202) - 0.5) * spread * 2;
    const py = getHeight(px, pz) + 0.8 + hash2i(i, 203) * 5.2;

    leafData.push({
      x: px,
      y: py,
      z: pz,
      speedX: 1.4 + hash2i(i, 204) * 1.8,
      speedZ: 0.4 + (hash2i(i, 205) - 0.5) * 1.1,
      phase: hash2i(i, 206) * Math.PI * 2,
      amp: 0.5 + hash2i(i, 207) * 0.9,
      scale: 0.75 + hash2i(i, 208) * 0.75,
    });
  }
  group.add(driftingLeaves);

  const lDummy = new THREE.Object3D();

  return {
    group,
    update: (time: number) => {
      for (let i = 0; i < leafCount; i++) {
        const d = leafData[i];
        const t = time + d.phase;
        // Wrap smoothly around the central meadow
        const wx = ((d.x + time * d.speedX + 45) % 95) - 45;
        const wz = ((d.z + time * d.speedZ + 45) % 95) - 45;
        const wy = d.y + Math.sin(t * 1.7) * d.amp;

        lDummy.position.set(wx, wy, wz);
        lDummy.rotation.set(
          Math.sin(t * 2.1) * 0.9,
          t * 1.4,
          Math.cos(t * 1.8) * 0.8
        );
        lDummy.scale.setScalar(d.scale);
        lDummy.updateMatrix();
        driftingLeaves.setMatrixAt(i, lDummy.matrix);
      }
      driftingLeaves.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      leafGeo.dispose();
      leafMat.dispose();
    },
  };
}
