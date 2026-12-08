import * as THREE from 'three';
import { hash2i } from './terrain';

export interface SkySystem {
  group: THREE.Group;
  update: (time: number, centerPos: THREE.Vector3) => void;
  dispose: () => void;
}

export function createStylizedSky(sunDir: THREE.Vector3): SkySystem {
  const group = new THREE.Group();

  // 1. Vivid Azure Sky Dome (matches Image 1 vibrant blue gradient & sunlit horizon)
  const skyGeo = new THREE.SphereGeometry(360, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uZenith: { value: new THREE.Color(0x0463e6) },
      uMidSky: { value: new THREE.Color(0x2899ff) },
      uHorizon: { value: new THREE.Color(0xb6e8ff) },
      uSunGlow: { value: new THREE.Color(0xfff6cf) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunGlow * pow(sunAmt, 14.0) * 0.28;
        col = mix(col, vec3(1.0, 0.99, 0.92), smoothstep(0.996, 0.9992, sunAmt));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Distant Misty Mountain Peaks Ring (like the blue mountain silhouette on the right of Image 1)
  const ridgeGeo = new THREE.ConeGeometry(48, 46, 7);
  ridgeGeo.translate(0, 18, 0);
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b76c8,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
    fog: true,
  });

  const mountainCount = 28;
  const mountains = new THREE.InstancedMesh(ridgeGeo, ridgeMat, mountainCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mountainCount; i++) {
    const angle = (i / mountainCount) * Math.PI * 2 + (hash2i(i, 11) - 0.5) * 0.14;
    const radius = 240 + hash2i(i, 23) * 35;
    const scaleX = 1.0 + hash2i(i, 37) * 1.15;
    const scaleY = 0.55 + hash2i(i, 41) * 0.95;
    dummy.position.set(Math.cos(angle) * radius, 6, Math.sin(angle) * radius);
    dummy.rotation.y = hash2i(i, 53) * Math.PI;
    dummy.scale.set(scaleX, scaleY, scaleX * 0.85);
    dummy.updateMatrix();
    mountains.setMatrixAt(i, dummy.matrix);
  }
  mountains.instanceMatrix.needsUpdate = true;
  mountains.computeBoundingSphere();
  group.add(mountains);

  // 3. Fluffy Stylized Cumulus Clouds (bright white tops, soft cerulean-tinted bottoms)
  const cloudPuffGeo = new THREE.IcosahedronGeometry(1, 2);
  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0xdbeeff,
    emissiveIntensity: 0.35,
    fog: false,
  });

  interface CloudCluster {
    group: THREE.Group;
    baseAngle: number;
    radius: number;
    height: number;
    speed: number;
  }

  const clouds: CloudCluster[] = [];
  const cloudCount = 16;

  for (let i = 0; i < cloudCount; i++) {
    const cGroup = new THREE.Group();
    const puffs = 4 + Math.floor(hash2i(i, 71) * 4);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      const px = (p - (puffs - 1) * 0.5) * 7.5 + (hash2i(i * 10 + p, 1) - 0.5) * 3;
      const py = Math.sin((p / Math.max(1, puffs - 1)) * Math.PI) * 3.8 + (hash2i(i * 10 + p, 2) - 0.5) * 1.5;
      const pz = (hash2i(i * 10 + p, 3) - 0.5) * 5;
      const sx = 6.5 + hash2i(i * 10 + p, 4) * 5.5;
      const sy = 4.2 + hash2i(i * 10 + p, 5) * 3.5;
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sx * 0.85);
      cGroup.add(puff);
    }

    const baseAngle = (i / cloudCount) * Math.PI * 2 + hash2i(i, 89) * 0.3;
    const radius = 155 + hash2i(i, 97) * 75;
    const height = 74 + hash2i(i, 101) * 32;
    cGroup.position.set(Math.cos(baseAngle) * radius, height, Math.sin(baseAngle) * radius);
    cGroup.lookAt(0, height - 10, 0);
    group.add(cGroup);

    clouds.push({
      group: cGroup,
      baseAngle,
      radius,
      height,
      speed: 0.008 + hash2i(i, 113) * 0.007,
    });
  }

  return {
    group,
    update: (time: number, centerPos: THREE.Vector3) => {
      skyDome.position.copy(centerPos);
      mountains.position.set(centerPos.x, 0, centerPos.z);
      for (const c of clouds) {
        const a = c.baseAngle + time * c.speed;
        c.group.position.set(
          centerPos.x + Math.cos(a) * c.radius,
          c.height,
          centerPos.z + Math.sin(a) * c.radius
        );
        c.group.lookAt(centerPos.x, c.height - 12, centerPos.z);
      }
    },
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      ridgeGeo.dispose();
      ridgeMat.dispose();
      cloudPuffGeo.dispose();
      cloudMat.dispose();
    },
  };
}
