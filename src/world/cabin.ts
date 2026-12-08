import * as THREE from 'three';
import { CABIN_CONFIG } from './terrain';
import type { WorldTextures } from './textures';

export interface CabinSystem {
  group: THREE.Group;
  doorWorldPos: THREE.Vector3;
  isDoorOpen: boolean;
  toggleDoor: () => boolean;
  update: (dt: number, time: number) => void;
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  dispose: () => void;
}

export function createForestCabin(textures: WorldTextures): CabinSystem {
  const group = new THREE.Group();
  group.position.set(CABIN_CONFIG.x, CABIN_CONFIG.groundY, CABIN_CONFIG.z);

  const disposables: Array<{ dispose: () => void }> = [];

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodPlank,
    roughness: 0.84,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x56341c,
    roughness: 0.88,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roofShingle,
    roughness: 0.88,
    metalness: 0.03,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stone,
    roughness: 0.92,
    metalness: 0.02,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffa838,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.25,
    metalness: 0.85,
  });

  disposables.push(wallMat, trimMat, roofMat, stoneMat, glassMat, brassMat);

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    castShadow = true
  ): THREE.Mesh => {
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // 1. Stone Foundation & Wooden Porch Deck
  addPart(new THREE.BoxGeometry(10.6, 0.65, 10.6), stoneMat, 0, 0.22, 0, 0, 0, 0, false);
  addPart(new THREE.BoxGeometry(10.8, 0.24, 3.2), trimMat, 0, 0.48, 6.4, 0, 0, 0, false);
  // Porch steps leading toward footpath
  addPart(new THREE.BoxGeometry(3.8, 0.22, 0.85), trimMat, 0, 0.26, 8.2, 0, 0, 0, false);
  addPart(new THREE.BoxGeometry(3.8, 0.18, 0.75), stoneMat, 0, 0.09, 8.8, 0, 0, 0, false);

  // 2. Interior Floor
  addPart(new THREE.BoxGeometry(9.8, 0.15, 9.8), trimMat, 0, 0.56, 0, 0, 0, 0, false);

  // 3. Cabin Walls (Rear, Left, Right, and Front with framed Doorway)
  const wallH = 4.0;
  const wallY = 0.6 + wallH * 0.5;
  addPart(new THREE.BoxGeometry(10.0, wallH, 0.35), wallMat, 0, wallY, -4.85);
  addPart(new THREE.BoxGeometry(0.35, wallH, 10.0), wallMat, -4.85, wallY, 0);
  addPart(new THREE.BoxGeometry(0.35, wallH, 10.0), wallMat, 4.85, wallY, 0);

  // Front wall segments leaving a 2.4m x 3.2m framed doorway at x = -1.2..1.2, z = 4.85
  addPart(new THREE.BoxGeometry(3.9, wallH, 0.35), wallMat, -3.05, wallY, 4.85);
  addPart(new THREE.BoxGeometry(3.9, wallH, 0.35), wallMat, 3.05, wallY, 4.85);
  addPart(new THREE.BoxGeometry(2.4, 0.8, 0.35), wallMat, 0, 4.2, 4.85);

  // Corner timber posts & Doorway jambs
  for (const [cx, cz] of [
    [-4.95, -4.95],
    [4.95, -4.95],
    [-4.95, 4.95],
    [4.95, 4.95],
    [-1.2, 4.88],
    [1.2, 4.88],
  ]) {
    addPart(new THREE.BoxGeometry(0.38, wallH + 0.15, 0.38), trimMat, cx, wallY, cz);
  }

  // Porch pillars supporting front overhang
  for (const px of [-4.6, -1.8, 1.8, 4.6]) {
    addPart(new THREE.CylinderGeometry(0.16, 0.2, 3.9, 8), trimMat, px, 2.55, 7.6);
  }

  // 4. Pitched Gable Roof + Gable End Triangles + Porch Awning
  const roofSlopeAngle = 0.54;
  addPart(new THREE.BoxGeometry(12.2, 0.28, 7.2), roofMat, 0, 5.75, -2.6, -roofSlopeAngle, 0, 0);
  addPart(new THREE.BoxGeometry(12.2, 0.28, 7.4), roofMat, 0, 5.75, 2.6, roofSlopeAngle, 0, 0);
  // Porch awning roof
  addPart(new THREE.BoxGeometry(11.4, 0.22, 3.6), roofMat, 0, 4.35, 6.45, 0.22, 0, 0);
  // Timber ridge beam
  addPart(new THREE.BoxGeometry(12.5, 0.35, 0.35), trimMat, 0, 7.45, 0);

  // Side gable triangles (ExtrudeGeometry)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.95, 0);
  gableShape.lineTo(4.95, 0);
  gableShape.lineTo(0, 2.95);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.34, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  addPart(gableGeo, wallMat, -5.0, 4.55, 0);
  addPart(gableGeo.clone(), wallMat, 4.66, 4.55, 0);

  // 5. River-stone Chimney
  addPart(new THREE.BoxGeometry(1.45, 7.8, 1.45), stoneMat, 3.2, 4.4, -3.2);
  addPart(new THREE.BoxGeometry(1.75, 0.35, 1.75), trimMat, 3.2, 8.35, -3.2);

  // 6. Warm Glowing Cottage Windows (Front + Sides)
  const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
    addPart(new THREE.BoxGeometry(1.5, 1.45, 0.16), trimMat, wx, wy, wz, 0, rotY, 0, false);
    addPart(new THREE.BoxGeometry(1.18, 1.12, 0.2), glassMat, wx, wy, wz, 0, rotY, 0, false);
  };
  addWindow(-3.1, 2.55, 4.96, 0);
  addWindow(3.1, 2.55, 4.96, 0);
  addWindow(-4.96, 2.55, 0, Math.PI / 2);
  addWindow(4.96, 2.55, 0, Math.PI / 2);

  // 7. Hanging Porch Lantern + Warm Cabin Lights
  addPart(new THREE.BoxGeometry(0.32, 0.45, 0.32), brassMat, 1.75, 3.65, 5.45, 0, 0, 0, false);
  addPart(new THREE.SphereGeometry(0.14, 10, 8), glassMat, 1.75, 3.65, 5.45, 0, 0, 0, false);

  const porchLight = new THREE.PointLight(0xffb454, 1.4, 18, 1.8);
  porchLight.position.set(1.75, 3.5, 5.8);
  group.add(porchLight);

  const interiorLight = new THREE.PointLight(0xff9e3c, 1.6, 14, 1.8);
  interiorLight.position.set(0, 3.2, 0);
  group.add(interiorLight);

  // 8. Interactive Hinged Wooden Door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.12, 0.62, 4.88);
  group.add(doorPivot);

  const doorGeo = new THREE.BoxGeometry(2.24, 3.16, 0.14);
  doorGeo.translate(1.12, 1.58, 0);
  disposables.push(doorGeo);
  const doorMesh = new THREE.Mesh(doorGeo, trimMat);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  doorPivot.add(doorMesh);

  const handleGeo = new THREE.SphereGeometry(0.09, 10, 8);
  disposables.push(handleGeo);
  const handle = new THREE.Mesh(handleGeo, brassMat);
  handle.position.set(1.96, 1.52, 0.11);
  doorPivot.add(handle);

  const handleBack = new THREE.Mesh(handleGeo, brassMat);
  handleBack.position.set(1.96, 1.52, -0.11);
  doorPivot.add(handleBack);

  let isDoorOpen = false;
  let doorAngle = 0;

  const doorWorldPos = new THREE.Vector3(CABIN_CONFIG.x, CABIN_CONFIG.groundY + 1.8, CABIN_CONFIG.z + 5.2);

  // Wall collision AABBs in world space (leaving doorway open when door is open)
  const cx = CABIN_CONFIG.x;
  const cz = CABIN_CONFIG.z;
  const colliders = [
    { minX: cx - 5.2, maxX: cx + 5.2, minZ: cz - 5.2, maxZ: cz - 4.5 }, // Back wall
    { minX: cx - 5.2, maxX: cx - 4.5, minZ: cz - 5.2, maxZ: cz + 5.2 }, // Left wall
    { minX: cx + 4.5, maxX: cx + 5.2, minZ: cz - 5.2, maxZ: cz + 5.2 }, // Right wall
    { minX: cx - 5.2, maxX: cx - 1.2, minZ: cz + 4.5, maxZ: cz + 5.2 }, // Front-left wall
    { minX: cx + 1.2, maxX: cx + 5.2, minZ: cz + 4.5, maxZ: cz + 5.2 }, // Front-right wall
  ];

  return {
    group,
    doorWorldPos,
    get isDoorOpen() {
      return isDoorOpen;
    },
    toggleDoor: () => {
      isDoorOpen = !isDoorOpen;
      return isDoorOpen;
    },
    update: (dt: number, time: number) => {
      const targetAngle = isDoorOpen ? -Math.PI * 0.56 : 0;
      doorAngle += (targetAngle - doorAngle) * (1 - Math.exp(-9 * dt));
      doorPivot.rotation.y = doorAngle;

      // Subtle warm lantern flicker
      const flicker = 1 + Math.sin(time * 7.2) * 0.04 + Math.cos(time * 11.3) * 0.03;
      porchLight.intensity = 1.4 * flicker;
      interiorLight.intensity = 1.6 * flicker;
    },
    colliders,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
