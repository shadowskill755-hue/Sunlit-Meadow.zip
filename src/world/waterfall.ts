import * as THREE from 'three';
import { WATER_LEVEL, WATERFALL_CONFIG, getHeight, getRiverCenter, hash2i } from './terrain';
import type { FoliageAssets } from './foliage';
import type { WorldTextures } from './textures';

export interface WaterfallSystem {
  group: THREE.Group;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Builds a curved 3D cascade ribbon following the sculpted cliff drop from upper river lip
 * down into the plunge pool, so it never looks like a floating rectangular plank.
 */
function createCascadeGeometry(): THREE.BufferGeometry {
  const segX = 16; // across waterfall width (Z)
  const segY = 24; // down waterfall drop

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const topX = WATERFALL_CONFIG.cliffX + 0.8;
  const botX = WATERFALL_CONFIG.poolX + 2.2;
  const topY = WATERFALL_CONFIG.topY - 1.1;
  const botY = WATERFALL_CONFIG.bottomY - 0.5;

  for (let iy = 0; iy <= segY; iy++) {
    const v = 1 - iy / segY; // 1 at top lip, 0 at pool
    const fallT = iy / segY; // 0 at top, 1 at bottom

    // Smooth waterfall trajectory: curves horizontally over the lip then plunges down
    const arcX = THREE.MathUtils.lerp(topX, botX, Math.pow(fallT, 0.72));
    const arcY = THREE.MathUtils.lerp(topY, botY, Math.pow(fallT, 1.38));

    // Slightly wider at base than at lip
    const halfWidth = THREE.MathUtils.lerp(5.8, 8.2, fallT);

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const zOffset = (u - 0.5) * 2 * halfWidth;
      // Gentle convex arch along the cascade cross-section
      const bowX = Math.cos((u - 0.5) * Math.PI) * 0.95;

      positions.push(arcX - bowX, arcY, WATERFALL_CONFIG.centerZ + zOffset);
      normals.push(-0.92, 0.38, 0);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the winding river ribbon following getRiverCenter(x) from the plunge pool downstream.
 */
function createRiverRibbonGeometry(): THREE.BufferGeometry {
  const segLen = 64;
  const segW = 4;
  const xStart = WATERFALL_CONFIG.poolX + 2;
  const xEnd = -140;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segLen; i++) {
    const t = i / segLen;
    const x = THREE.MathUtils.lerp(xStart, xEnd, t);
    const cz = getRiverCenter(x);
    const width = i < 4 ? 26 : 22;

    for (let j = 0; j <= segW; j++) {
      const u = j / segW;
      const z = cz + (u - 0.5) * width;
      positions.push(x, WATER_LEVEL, z);
      normals.push(0, 1, 0);
      uvs.push(t * 14, u);
    }
  }

  for (let i = 0; i < segLen; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createWaterfallAndRiver(
  textures: WorldTextures,
  foliageAssets: FoliageAssets
): WaterfallSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Curved Cliff-Embedded Waterfall Cascade
  const cascadeGeo = createCascadeGeometry();
  const cascadeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uDeepWater: { value: new THREE.Color(0x0d88d8) },
      uBrightWater: { value: new THREE.Color(0x5ae2ff) },
      uFoam: { value: new THREE.Color(0xf4fcff) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepWater;
      uniform vec3 uBrightWater;
      uniform vec3 uFoam;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Multi-scale vertical water streaks flowing downward
        float streak1 = vnoise(vec2(vUv.x * 16.0, vUv.y * 10.0 + uTime * 3.8));
        float streak2 = vnoise(vec2(vUv.x * 34.0 + 3.1, vUv.y * 18.0 + uTime * 5.6));
        float stream = streak1 * 0.65 + streak2 * 0.35;

        // Soft side feathering so water blends cleanly into cliff rocks
        float sideFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

        // Crest foam at top lip and splash churn at bottom plunge pool
        float topCrest = smoothstep(0.82, 0.98, vUv.y);
        float bottomSplash = 1.0 - smoothstep(0.0, 0.28, vUv.y);
        float foamMask = clamp(smoothstep(0.56, 0.78, stream) * 0.7 + topCrest * 0.8 + bottomSplash * 0.95, 0.0, 1.0);

        vec3 waterCol = mix(uDeepWater, uBrightWater, smoothstep(0.25, 0.75, stream));
        vec3 finalCol = mix(waterCol, uFoam, foamMask);

        float alpha = sideFade * mix(0.86, 0.98, foamMask);
        if (alpha < 0.05) discard;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
  const cascadeMesh = new THREE.Mesh(cascadeGeo, cascadeMat);
  group.add(cascadeMesh);
  disposables.push(cascadeGeo, cascadeMat);

  // 2. Upper Plateau Stream feeding the cliff lip
  const upperStreamGeo = new THREE.PlaneGeometry(54, 14, 16, 4);
  upperStreamGeo.rotateX(-Math.PI / 2);
  const upperMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = sin(vUv.x * 28.0 + uTime * 4.2 + sin(vUv.y * 10.0) * 1.5) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.06, 0.56, 0.88), vec3(0.45, 0.9, 1.0), flow * 0.65);
        float edge = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
        gl_FragColor = vec4(col, edge * 0.85);
      }
    `,
  });
  const upperStream = new THREE.Mesh(upperStreamGeo, upperMat);
  upperStream.position.set(WATERFALL_CONFIG.cliffX + 27.6, WATERFALL_CONFIG.topY - 1.15, WATERFALL_CONFIG.centerZ);
  group.add(upperStream);
  disposables.push(upperStreamGeo, upperMat);

  // 3. Winding Valley River & Plunge Pool Surface
  const riverGeo = createRiverRibbonGeometry();
  const riverMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uPoolCenter: { value: new THREE.Vector2(WATERFALL_CONFIG.poolX + 2, WATERFALL_CONFIG.centerZ) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uPoolCenter;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        // Gentle downstream ripples
        float r1 = sin(vUv.x * 6.0 - uTime * 2.2 + cos(vUv.y * 8.0) * 1.4);
        float r2 = cos(vUv.x * 11.0 - uTime * 3.1 + vUv.y * 5.0);
        float shimmer = smoothstep(0.2, 0.95, (r1 + r2) * 0.25 + 0.5);

        // Concentric plunge pool churn ripples near waterfall impact
        float distPool = length(vWorldPos.xz - uPoolCenter);
        float poolRipple = sin(distPool * 2.4 - uTime * 4.5) * 0.5 + 0.5;
        float poolFoam = (1.0 - smoothstep(3.5, 13.5, distPool)) * smoothstep(0.45, 0.85, poolRipple);

        vec3 deep = vec3(0.05, 0.52, 0.84);
        vec3 shallow = vec3(0.24, 0.82, 0.96);
        vec3 foam = vec3(0.92, 0.99, 1.0);

        vec3 col = mix(deep, shallow, shimmer * 0.65);
        col = mix(col, foam, clamp(poolFoam * 0.85 + smoothstep(0.86, 0.98, shimmer) * 0.35, 0.0, 1.0));

        gl_FragColor = vec4(col, 0.84);
      }
    `,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  group.add(riverMesh);
  disposables.push(riverGeo, riverMat);

  // 4. Grounded Cliff Buttresses & Shoreline Boulders (rising cleanly from the valley floor)
  // Tall vertical crag columns flanking left/right of the cascade so nothing ever floats
  const buttresses: Array<{ x: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [
    // Left (North) gorge rock wall
    { x: 64.0, z: 14.2, sx: 6.5, sy: 17.0, sz: 5.5, rot: 0.3 },
    { x: 67.5, z: 13.0, sx: 7.0, sy: 21.0, sz: 6.2, rot: 1.4 },
    { x: 61.5, z: 15.8, sx: 4.8, sy: 11.5, sz: 4.5, rot: 2.1 },
    // Right (South) gorge rock wall
    { x: 64.0, z: 33.8, sx: 6.6, sy: 17.5, sz: 5.6, rot: 1.1 },
    { x: 67.5, z: 35.0, sx: 7.2, sy: 21.5, sz: 6.4, rot: 2.6 },
    { x: 61.5, z: 32.2, sx: 4.9, sy: 11.8, sz: 4.6, rot: 0.7 },
  ];

  for (const b of buttresses) {
    const rock = new THREE.Mesh(foliageAssets.boulderGeo, foliageAssets.boulderMat);
    // boulderGeo has flat bottom at local y = -0.35, so y = baseBottom + b.sy * 0.35 anchors it flush underground
    const baseBottom = WATER_LEVEL - 1.8;
    rock.position.set(b.x, baseBottom + b.sy * 0.35, b.z);
    rock.rotation.y = b.rot;
    rock.scale.set(b.sx, b.sy, b.sz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Low plunge pool shoreline boulders seated directly in the riverbanks
  const poolRocks: Array<[number, number, number, number]> = [
    [54.5, 14.0, 2.6, 0.7],
    [52.5, 33.5, 2.8, 1.8],
    [57.5, 11.5, 3.0, 2.1],
    [56.5, 36.8, 2.7, 0.4],
  ];
  for (const [rx, rz, rs, rot] of poolRocks) {
    const ry = Math.max(WATER_LEVEL - 1.2, getHeight(rx, rz));
    const rock = new THREE.Mesh(foliageAssets.boulderGeo, foliageAssets.boulderMat);
    rock.position.set(rx, ry + rs * 0.12, rz);
    rock.rotation.y = rot;
    rock.scale.set(rs * 1.15, rs * 0.72, rs);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 5. Soft Circular Mist Puffs rising from the plunge pool (NEVER glowing white squares!)
  const mistCount = 120;
  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(mistCount * 3);
  interface MistGrain {
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }
  const mistData: MistGrain[] = [];

  const resetMist = (idx: number, randomAge: boolean) => {
    const angle = hash2i(idx, 17) * Math.PI * 2;
    const radius = 1.5 + Math.random() * 8.5;
    mistPos[idx * 3] = WATERFALL_CONFIG.poolX + 2.5 + Math.cos(angle) * radius * 0.7;
    mistPos[idx * 3 + 1] = WATER_LEVEL + 0.4 + (randomAge ? Math.random() * 6 : 0);
    mistPos[idx * 3 + 2] = WATERFALL_CONFIG.centerZ + Math.sin(angle) * radius;
    return {
      vx: -0.9 + (Math.random() - 0.5) * 1.2,
      vy: 1.4 + Math.random() * 1.8,
      vz: (Math.random() - 0.5) * 1.4,
      life: randomAge ? Math.random() * 2.4 : 0,
      maxLife: 2.0 + Math.random() * 1.2,
    };
  };

  for (let i = 0; i < mistCount; i++) {
    mistData.push(resetMist(i, true));
  }
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));

  const mistMat = new THREE.PointsMaterial({
    map: textures.mist,
    color: 0xf4fbff,
    size: 5.5,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.frustumCulled = false;
  group.add(mistPoints);
  disposables.push(mistGeo, mistMat);

  return {
    group,
    update: (time: number, dt: number) => {
      cascadeMat.uniforms.uTime.value = time;
      upperMat.uniforms.uTime.value = time;
      riverMat.uniforms.uTime.value = time;

      const arr = mistGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < mistCount; i++) {
        const m = mistData[i];
        m.life += dt;
        arr[i * 3] += m.vx * dt;
        arr[i * 3 + 1] += m.vy * dt;
        arr[i * 3 + 2] += m.vz * dt;
        if (m.life >= m.maxLife) {
          mistData[i] = resetMist(i, false);
        }
      }
      mistGeo.attributes.position.needsUpdate = true;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
