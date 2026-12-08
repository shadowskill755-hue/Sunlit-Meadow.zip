import * as THREE from 'three';
import type { WorldTextures } from './textures';

export interface PlayerAvatar {
  group: THREE.Group;
  setWalkCycle: (dist: number, speed: number, airborne: boolean) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Builds a 6-part composite stylized woodland explorer avatar for 3rd-person view,
 * pivoted at bottom-center with a soft radial contact shadow disc.
 */
export function createPlayerAvatar(textures: WorldTextures): PlayerAvatar {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const disposables: Array<{ dispose: () => void }> = [];

  const tunicMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.75 });
  const capeMat = new THREE.MeshStandardMaterial({ color: 0xc86428, roughness: 0.82 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5d3b22, roughness: 0.62 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.65 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x3b6e28, roughness: 0.78 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.25, metalness: 0.85 });

  disposables.push(tunicMat, capeMat, leatherMat, skinMat, hatMat, buckleMat);

  const makeMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    bodyRoot.add(m);
    return m;
  };

  // Boots
  const leftLeg = makeMesh(new THREE.CapsuleGeometry(0.11, 0.36, 4, 8), leatherMat, -0.14, 0.3, 0);
  const rightLeg = makeMesh(new THREE.CapsuleGeometry(0.11, 0.36, 4, 8), leatherMat, 0.14, 0.3, 0);

  // Tunic torso & belt
  makeMesh(new THREE.CylinderGeometry(0.22, 0.3, 0.74, 10), tunicMat, 0, 0.88, 0);
  makeMesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 10), leatherMat, 0, 0.74, 0);
  makeMesh(new THREE.BoxGeometry(0.12, 0.11, 0.06), buckleMat, 0, 0.74, -0.24);

  // Explorer backpack
  makeMesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), capeMat, 0, 0.96, 0.26);

  // Arms
  const leftArm = makeMesh(new THREE.CapsuleGeometry(0.08, 0.36, 4, 8), tunicMat, -0.31, 0.92, 0);
  const rightArm = makeMesh(new THREE.CapsuleGeometry(0.08, 0.36, 4, 8), tunicMat, 0.31, 0.92, 0);

  // Head & wide-brim forest hat
  makeMesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat, 0, 1.46, 0);
  makeMesh(new THREE.CylinderGeometry(0.12, 0.22, 0.26, 10), hatMat, 0, 1.66, 0);
  makeMesh(new THREE.CylinderGeometry(0.38, 0.4, 0.05, 14), hatMat, 0, 1.56, 0);

  // Contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.55, 16);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return {
    group,
    setWalkCycle: (dist: number, speed: number, airborne: boolean) => {
      if (airborne) {
        bodyRoot.position.y = 0.04;
        leftLeg.rotation.x = 0.35;
        rightLeg.rotation.x = -0.35;
        leftArm.rotation.x = -0.5;
        rightArm.rotation.x = -0.5;
        return;
      }
      const strideAmp = Math.min(1, speed / 10) * 0.55;
      const swing = Math.sin(dist * 1.9) * strideAmp;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;
      bodyRoot.position.y = Math.abs(Math.sin(dist * 1.9)) * strideAmp * 0.09;
    },
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
