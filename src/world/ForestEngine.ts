import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CABIN_CONFIG,
  SPAWN_CONFIG,
  WATERFALL_CONFIG,
  clamp,
  getHeight,
} from './terrain';
import { createWorldTextures } from './textures';
import { createStylizedSky } from './sky';
import { createFoliageAssets, createHeroMeadowVignette } from './foliage';
import { createWaterfallAndRiver } from './waterfall';
import { createForestCabin } from './cabin';
import { createChunkManager } from './chunks';
import { createPlayerAvatar } from './playerModel';
import { createWorldAudio } from './audio';

export type GamePhase = 'title' | 'playing' | 'paused';
export type CameraPerspective = '1st' | '3rd';
export type QualityFps = 60 | 30;

export interface HudSnapshot {
  posX: number;
  posZ: number;
  alt: number;
  speed: number;
  zone: string;
  nearDoor: boolean;
  doorOpen: boolean;
  cameraMode: CameraPerspective;
  flyMode: boolean;
  fpsCap: QualityFps;
  muted: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onWebglUnavailable: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ForestEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private phase: GamePhase = 'title';
  private cameraMode: CameraPerspective = '1st';
  private flyMode = false;
  private flyHeld = false;
  private fpsCap: QualityFps = 60;

  private playerPos = new THREE.Vector3(SPAWN_CONFIG.x, getHeight(SPAWN_CONFIG.x, SPAWN_CONFIG.z), SPAWN_CONFIG.z);
  private velocityY = 0;
  private onGround = true;
  private yaw: number = SPAWN_CONFIG.yaw;
  private pitch = -0.05;
  private walkDist = 0;
  private lastStepDist = 0;
  private currentSpeed = 0;

  private keys = new Set<string>();
  private joyVX = 0;
  private joyVY = 0;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  private frameId = 0;
  private disposed = false;
  private simTime = 0;
  private lastTickMs = 0;
  private lastHudEmitMs = 0;
  private lastFrameDrawMs = 0;

  private sunLight!: THREE.DirectionalLight;
  private envMap!: THREE.Texture;
  private textures!: ReturnType<typeof createWorldTextures>;
  private sky!: ReturnType<typeof createStylizedSky>;
  private foliage!: ReturnType<typeof createFoliageAssets>;
  private vignette!: ReturnType<typeof createHeroMeadowVignette>;
  private waterfall!: ReturnType<typeof createWaterfallAndRiver>;
  private cabin!: ReturnType<typeof createForestCabin>;
  private chunks!: ReturnType<typeof createChunkManager>;
  private avatar!: ReturnType<typeof createPlayerAvatar>;
  private audio = createWorldAudio();

  private joyEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;

  // Scratch vectors (zero GC in render loop)
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _move = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _camDesired = new THREE.Vector3();
  private readonly _lookTarget = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.init();
  }

  public bindJoystickElements(joyEl: HTMLElement | null, knobEl: HTMLElement | null) {
    this.joyEl = joyEl;
    this.knobEl = knobEl;
  }

  private init() {
    this.isSoftwareGl = detectSoftwareWebGL();
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebglUnavailable();
      return;
    }

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'forest-canvas');
    this.container.appendChild(canvas);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd8ff);
    this.scene.fog = new THREE.FogExp2(0x9bd8ff, 0.0044);

    const aspect = (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 440);
    this.camera.rotation.order = 'YXZ';

    // Mandatory Studio PMREM Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmrem.dispose();

    // Warm Sun Key + Sky/Grass Hemisphere Fill (rich sunlit saturation matching Image 1)
    const sunDir = new THREE.Vector3(62, 85, 38).normalize();
    this.sunLight = new THREE.DirectionalLight(0xfff2d2, 1.68);
    this.sunLight.position.copy(sunDir).multiplyScalar(110);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 220;
      const d = 52;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const hemi = new THREE.HemisphereLight(0x88d4ff, 0x456b18, 0.88);
    this.scene.add(hemi);

    // Build World Systems
    this.textures = createWorldTextures(this.renderer);
    this.sky = createStylizedSky(sunDir);
    this.scene.add(this.sky.group);

    this.foliage = createFoliageAssets(this.textures);
    this.vignette = createHeroMeadowVignette(this.foliage, this.textures);
    this.scene.add(this.vignette.group);

    this.waterfall = createWaterfallAndRiver(this.textures, this.foliage);
    this.scene.add(this.waterfall.group);

    this.cabin = createForestCabin(this.textures);
    this.scene.add(this.cabin.group);

    this.chunks = createChunkManager(this.scene, this.textures, this.foliage);
    this.chunks.update(this.playerPos.x, this.playerPos.z);

    this.avatar = createPlayerAvatar(this.textures);
    this.avatar.setVisible(false);
    this.scene.add(this.avatar.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTickMs = performance.now();
    this.syncCameraAndRender();
    this.emitHud(true);
    this.scheduleNextTick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onWebglUnavailable();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private onBlur = () => {
    this.keys.clear();
    this.flyHeld = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.flyHeld = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock();
    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startPlay();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.setPhase(this.phase === 'playing' ? 'paused' : 'playing');
      return;
    }

    if (this.phase !== 'playing') return;

    if (!e.repeat) {
      if (e.code === 'KeyF' || e.code === 'KeyE') {
        this.tryToggleDoor();
      } else if (e.code === 'KeyV') {
        this.toggleCameraMode();
      } else if (e.code === 'KeyG') {
        this.toggleFlyMode();
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      } else if (e.code === 'Space' && !this.flyMode && this.onGround) {
        this.velocityY = 10.5;
        this.onGround = false;
        this.audio.playJump();
      }
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const canvas = this.renderer.domElement;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture failures in synthetic environments
    }

    const isTouch = e.pointerType === 'touch';
    const leftHalf = e.clientX < window.innerWidth * 0.45;

    if (isTouch && leftHalf && this.joyPointerId === null) {
      this.joyPointerId = e.pointerId;
      this.joyOriginX = e.clientX;
      this.joyOriginY = e.clientY;
      this.joyVX = 0;
      this.joyVY = 0;
      if (this.joyEl) {
        this.joyEl.style.left = `${e.clientX}px`;
        this.joyEl.style.top = `${e.clientY}px`;
        this.joyEl.style.opacity = '1';
      }
      if (this.knobEl) {
        this.knobEl.style.transform = 'translate(0px, 0px)';
      }
    } else if (this.lookPointerId === null) {
      this.lookPointerId = e.pointerId;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;

    if (e.pointerId === this.joyPointerId) {
      let dx = e.clientX - this.joyOriginX;
      let dy = e.clientY - this.joyOriginY;
      const radius = 56;
      const len = Math.hypot(dx, dy);
      if (len > radius) {
        dx = (dx / len) * radius;
        dy = (dy / len) * radius;
      }
      if (this.knobEl) {
        this.knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      }
      this.joyVX = dx / radius;
      this.joyVY = -dy / radius;
      return;
    }

    if (e.pointerId !== this.lookPointerId) return;
    let dx = 0;
    let dy = 0;
    if (document.pointerLockElement === this.renderer.domElement) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else {
      dx = e.clientX - this.lastLookX;
      dy = e.clientY - this.lastLookY;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
    const sens = e.pointerType === 'touch' ? 0.0048 : 0.0032;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.35, 1.35);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.joyPointerId) {
      this.joyPointerId = null;
      this.joyVX = 0;
      this.joyVY = 0;
      if (this.joyEl) this.joyEl.style.opacity = '0';
      if (this.knobEl) this.knobEl.style.transform = 'translate(0px, 0px)';
    }
    if (e.pointerId === this.lookPointerId) {
      this.lookPointerId = null;
    }
  };

  public unlockAudio() {
    this.audio.unlock();
  }

  public startPlay(fromUserGesture = false) {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.setPhase('playing');
    this.syncCameraAndRender();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  public setPhase(next: GamePhase) {
    if (this.phase === next) return;
    this.phase = next;
    document.body.dataset.state = next;
    this.keys.clear();
    this.flyHeld = false;
    if (next !== 'playing' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.callbacks.onPhaseChange(next);
    this.emitHud(true);
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === '1st' ? '3rd' : '1st';
    this.avatar.setVisible(this.cameraMode === '3rd');
    this.emitHud(true);
  }

  public toggleFlyMode() {
    this.flyMode = !this.flyMode;
    this.velocityY = 0;
    this.emitHud(true);
  }

  public setFlyHeld(held: boolean) {
    this.audio.unlock();
    this.flyHeld = held;
    if (held && !this.flyMode) {
      this.flyMode = true;
      this.emitHud(true);
    }
  }

  public toggleFpsCap() {
    this.fpsCap = this.fpsCap === 60 ? 30 : 60;
    this.chunks.setDenseFoliage(this.fpsCap === 60);
    this.emitHud(true);
  }

  public toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud(true);
  }

  public tryToggleDoor(): boolean {
    if (this.playerPos.distanceTo(this.cabin.doorWorldPos) < 6.8) {
      const open = this.cabin.toggleDoor();
      this.audio.playDoor(open);
      this.emitHud(true);
      return true;
    }
    return false;
  }

  public teleportTo(landmark: 'cabin' | 'waterfall' | 'meadow') {
    if (landmark === 'cabin') {
      const cx = CABIN_CONFIG.x;
      const cz = CABIN_CONFIG.z + 14.5;
      this.playerPos.set(cx, getHeight(cx, cz), cz);
      this.yaw = 0; // Looking -Z straight at the Forest Cabin front porch & door
      this.pitch = 0.04;
    } else if (landmark === 'waterfall') {
      const wx = 34;
      const wz = 24;
      this.playerPos.set(wx, getHeight(wx, wz), wz);
      this.yaw = -Math.PI * 0.5; // Looking +X straight at the waterfall cascade & plunge pool
      this.pitch = 0.08;
    } else {
      const mx = -4;
      const mz = 10;
      this.playerPos.set(mx, getHeight(mx, mz), mz);
      this.yaw = -1.55;
      this.pitch = -0.02;
    }
    this.velocityY = 0;
    this.flyMode = false;
    this.chunks.update(this.playerPos.x, this.playerPos.z);
    this.setPhase('playing');
    this.syncCameraAndRender();
    this.emitHud(true);
  }

  private isInsideCabinBox(x: number, z: number): boolean {
    const r = 0.45;
    for (const c of this.cabin.colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    // Closed door blocks doorway
    if (!this.cabin.isDoorOpen) {
      const dx = CABIN_CONFIG.x;
      const dz = CABIN_CONFIG.z + 4.88;
      if (Math.abs(x - dx) < 1.25 && Math.abs(z - dz) < 0.48) {
        return true;
      }
    }
    return false;
  }

  private getFloorHeight(x: number, z: number): number {
    let ground = getHeight(x, z);
    // Cabin floor & porch deck elevation
    const dx = Math.abs(x - CABIN_CONFIG.x);
    const dz = z - CABIN_CONFIG.z;
    if (dx < 5.2 && dz > -5.2 && dz < 8.4) {
      if (dz < 5.0) {
        ground = Math.max(ground, CABIN_CONFIG.groundY + 0.64);
      } else if (dz < 8.0) {
        ground = Math.max(ground, CABIN_CONFIG.groundY + 0.6);
      } else {
        ground = Math.max(ground, CABIN_CONFIG.groundY + 0.35);
      }
    }
    return ground;
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private syncCameraAndRender() {
    if (this.phase === 'title') {
      this.applyTitleCamera();
    } else {
      this.updatePlayer(0.016);
    }
    this.sky.update(this.simTime, this.camera.position);
    this.sunLight.target.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.sunLight.position.set(this.playerPos.x + 62, this.playerPos.y + 85, this.playerPos.z + 38);
    this.renderer.render(this.scene, this.camera);
  }

  private applyTitleCamera() {
    const angle = this.simTime * 0.085;
    // Orbit gently south-west of cabin so Cabin (left), Hero Bush (center), and Waterfall (right) frame together
    const tourX = -26 + Math.sin(angle) * 10;
    const tourZ = 16 + Math.cos(angle) * 8;
    const tourY = Math.max(getHeight(tourX, tourZ) + 4.8, 20.5 + Math.sin(angle * 1.4) * 1.2);

    this.camera.position.set(tourX, tourY, tourZ);
    this._lookTarget.set(12, 17.5, 10);
    this.camera.lookAt(this._lookTarget);
  }

  private tick() {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTickMs) / 1000;
    this.lastTickMs = now;

    if (!this.isSoftwareGl && this.fpsCap === 30 && now - this.lastFrameDrawMs < 31) {
      this.scheduleNextTick();
      return;
    }
    this.lastFrameDrawMs = now;

    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase !== 'paused') {
      this.simTime += dt;
      this.foliage.updateWind(this.simTime);
      this.vignette.update(this.simTime);
      this.waterfall.update(this.simTime, dt);
      this.cabin.update(dt, this.simTime);
    }

    if (this.phase === 'title') {
      this.applyTitleCamera();
      this.sky.update(this.simTime, this.camera.position);
      this.chunks.update(this.camera.position.x, this.camera.position.z);
      this.audio.updateAmbience(999, false);
    } else if (this.phase === 'playing') {
      this.updatePlayer(dt);
      this.sky.update(this.simTime, this.camera.position);
      this.chunks.update(this.playerPos.x, this.playerPos.z);

      const wfDist = Math.hypot(
        this.playerPos.x - WATERFALL_CONFIG.poolX,
        this.playerPos.z - WATERFALL_CONFIG.centerZ
      );
      this.audio.updateAmbience(wfDist, true);
    }

    // Keep directional shadow camera tightly anchored around the focal world
    this.sunLight.target.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.sunLight.position.set(this.playerPos.x + 62, this.playerPos.y + 85, this.playerPos.z + 38);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudEmitMs > 110) {
      this.emitHud(false);
      this.lastHudEmitMs = now;
    }

    this.scheduleNextTick();
  }

  private updatePlayer(dt: number) {
    let mf = this.joyVY;
    let ms = this.joyVX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mf += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mf -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ms += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ms -= 1;

    let mag = Math.hypot(mf, ms);
    if (mag > 1) {
      mf /= mag;
      ms /= mag;
      mag = 1;
    }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.55 : 1.0;
    const baseSpeed = this.flyMode ? 19 : 11.5 * sprint;

    this._fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this._move.set(0, 0, 0).addScaledVector(this._fwd, mf).addScaledVector(this._right, ms);

    if (mag > 0.01) {
      this._move.normalize();
      const stepX = this._move.x * baseSpeed * mag * dt;
      const stepZ = this._move.z * baseSpeed * mag * dt;

      const nextX = clamp(this.playerPos.x + stepX, -155, 145);
      if (!this.isInsideCabinBox(nextX, this.playerPos.z)) {
        this.playerPos.x = nextX;
      }

      const nextZ = clamp(this.playerPos.z + stepZ, -155, 145);
      if (!this.isInsideCabinBox(this.playerPos.x, nextZ)) {
        this.playerPos.z = nextZ;
      }

      this.currentSpeed = baseSpeed * mag;
      const stepDelta = this.currentSpeed * dt;
      this.walkDist += stepDelta;
      if (this.onGround && !this.flyMode && this.walkDist - this.lastStepDist > 2.35) {
        const onWood =
          Math.abs(this.playerPos.x - CABIN_CONFIG.x) < 5.3 &&
          this.playerPos.z > CABIN_CONFIG.z - 5.3 &&
          this.playerPos.z < CABIN_CONFIG.z + 8.3;
        this.audio.playStep(onWood);
        this.lastStepDist = this.walkDist;
      }
    } else {
      this.currentSpeed = 0;
    }

    const floorY = this.getFloorHeight(this.playerPos.x, this.playerPos.z);

    if (this.flyMode) {
      if (this.flyHeld || this.keys.has('Space')) {
        this.playerPos.y += 16 * dt;
      } else if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) {
        this.playerPos.y -= 16 * dt;
      }
      if (this.playerPos.y < floorY) {
        this.playerPos.y = floorY;
      }
      this.onGround = this.playerPos.y <= floorY + 0.05;
    } else {
      this.velocityY -= 26 * dt;
      this.playerPos.y += this.velocityY * dt;
      if (this.playerPos.y <= floorY) {
        this.playerPos.y = floorY;
        this.velocityY = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
    }

    // Avatar transform & walk animation
    this.avatar.group.position.copy(this.playerPos);
    this.avatar.group.rotation.y = this.yaw;
    this.avatar.setWalkCycle(this.walkDist, this.currentSpeed, !this.onGround || this.flyMode);

    // Camera framing (1st-person eye height or smooth 3rd-person chase with ground pull-in)
    const eyeHeight = 1.72;
    this._camTarget.set(this.playerPos.x, this.playerPos.y + eyeHeight, this.playerPos.z);

    if (this.cameraMode === '1st') {
      const bob =
        this.onGround && !this.flyMode && this.currentSpeed > 0.5
          ? Math.sin(this.walkDist * 2.1) * 0.045
          : 0;
      this.camera.position.set(this._camTarget.x, this._camTarget.y + bob, this._camTarget.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    } else {
      const chaseDist = 5.4;
      const cosP = Math.cos(this.pitch * 0.75);
      const offsetX = Math.sin(this.yaw) * cosP * chaseDist;
      const offsetZ = Math.cos(this.yaw) * cosP * chaseDist;
      const offsetY = Math.sin(-this.pitch * 0.75) * chaseDist + 1.35;

      this._camDesired.set(
        this._camTarget.x + offsetX,
        this._camTarget.y + offsetY,
        this._camTarget.z + offsetZ
      );
      const camGround = getHeight(this._camDesired.x, this._camDesired.z) + 0.8;
      if (this._camDesired.y < camGround) {
        this._camDesired.y = camGround;
      }

      const damp = 1 - Math.exp(-12 * dt);
      this.camera.position.lerp(this._camDesired, damp);
      this._lookTarget.set(this._camTarget.x, this._camTarget.y + 0.25, this._camTarget.z);
      this.camera.lookAt(this._lookTarget);
    }
  }

  private getCurrentZoneName(): string {
    if (Math.hypot(this.playerPos.x - CABIN_CONFIG.x, this.playerPos.z - CABIN_CONFIG.z) < 13) {
      return 'Forest Cabin';
    }
    if (Math.hypot(this.playerPos.x - WATERFALL_CONFIG.poolX, this.playerPos.z - WATERFALL_CONFIG.centerZ) < 26) {
      return 'Cascade Gorge';
    }
    if (this.playerPos.x > 64) {
      return 'Upper Ridge';
    }
    return 'Sunlit Meadow';
  }

  private emitHud(force: boolean) {
    if (!force && this.phase === 'title') return;
    const nearDoor = this.playerPos.distanceTo(this.cabin.doorWorldPos) < 6.8;
    this.callbacks.onHudUpdate({
      posX: this.playerPos.x,
      posZ: this.playerPos.z,
      alt: this.playerPos.y,
      speed: this.currentSpeed,
      zone: this.getCurrentZoneName(),
      nearDoor,
      doorOpen: this.cabin.isDoorOpen,
      cameraMode: this.cameraMode,
      flyMode: this.flyMode,
      fpsCap: this.fpsCap,
      muted: this.audio.isMuted(),
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      canvas.removeEventListener('pointercancel', this.onPointerUp);
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.remove();
    }

    this.chunks?.dispose();
    this.cabin?.dispose();
    this.waterfall?.dispose();
    this.vignette?.dispose();
    this.foliage?.dispose();
    this.sky?.dispose();
    this.textures?.dispose();
    this.avatar?.dispose();
    this.envMap?.dispose();
    this.audio.dispose();
    this.renderer?.dispose();
  }
}
