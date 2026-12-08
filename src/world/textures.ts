import * as THREE from 'three';

export interface WorldTextures {
  groundAlbedo: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  grassTuft: THREE.CanvasTexture;
  leafCluster: THREE.CanvasTexture;
  singleLeaf: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  roofShingle: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  mist: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMeadowGround(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const rng = makeSeededRng(4207);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  // Vibrant sunlit meadow green base matching Image 1's chartreuse/emerald ground
  ctx.fillStyle = '#5eb618';
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft organic soil & moss blotches (wrapped across edges for seamless tiling)
  const patches = [
    { color: 'rgba(148, 206, 36, 0.32)', count: 48, minR: 22, maxR: 60 },
    { color: 'rgba(54, 132, 20, 0.28)', count: 45, minR: 20, maxR: 54 },
    { color: 'rgba(128, 122, 34, 0.18)', count: 32, minR: 16, maxR: 42 },
  ];

  for (const p of patches) {
    for (let i = 0; i < p.count; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = p.minR + rng() * (p.maxR - p.minR);
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const grad = ctx.createRadialGradient(x + ox, y + oy, r * 0.1, x + ox, y + oy, r);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Painterly ground grass strokes & micro-texture
  for (let i = 0; i < 2800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 11;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 0.85;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;

    const shade = rng();
    let strokeColor = '#4da416';
    let bumpVal = 148;
    if (shade > 0.72) {
      strokeColor = '#9ae224';
      bumpVal = 190;
    } else if (shade < 0.28) {
      strokeColor = '#317210';
      bumpVal = 108;
    } else if (shade < 0.38) {
      strokeColor = '#7e9c22';
      bumpVal = 122;
    }

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -20 || x + ox > size + 20 || y + oy < -20 || y + oy > size + 20) continue;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.1 + rng() * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + dy);
        ctx.stroke();

        bCtx.strokeStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        bCtx.lineWidth = 1.4;
        bCtx.beginPath();
        bCtx.moveTo(x + ox, y + oy);
        bCtx.lineTo(x + ox + dx, y + oy + dy);
        bCtx.stroke();
      }
    }
  }

  // Tiny wildflower & pebble accents
  for (let i = 0; i < 70; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.2 + rng() * 1.6;
    ctx.fillStyle = rng() > 0.35 ? 'rgba(220, 245, 110, 0.7)' : 'rgba(255, 250, 210, 0.75)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    albedo: finalizeTexture(albedoCanvas, true, anisotropy, 10),
    bump: finalizeTexture(bumpCanvas, false, anisotropy, 10),
  };
}

function createGrassTuftTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const blades = [
    { bx: 68, tipX: 28, tipY: 92, w: 15, curve: -18, shade: 0.75 },
    { bx: 88, tipX: 60, tipY: 42, w: 17, curve: -14, shade: 0.92 },
    { bx: 108, tipX: 98, tipY: 22, w: 19, curve: -6, shade: 1.0 },
    { bx: 128, tipX: 132, tipY: 16, w: 20, curve: 8, shade: 1.05 },
    { bx: 148, tipX: 164, tipY: 34, w: 18, curve: 12, shade: 0.95 },
    { bx: 168, tipX: 198, tipY: 62, w: 16, curve: 16, shade: 0.88 },
    { bx: 186, tipX: 228, tipY: 106, w: 14, curve: 20, shade: 0.74 },
    { bx: 118, tipX: 82, tipY: 68, w: 15, curve: -12, shade: 0.84 },
    { bx: 142, tipX: 178, tipY: 74, w: 15, curve: 14, shade: 0.82 },
  ];

  for (const b of blades) {
    const baseY = size + 6;
    const midX = (b.bx + b.tipX) * 0.5 + b.curve;
    const midY = (baseY + b.tipY) * 0.52;

    const grad = ctx.createLinearGradient(b.bx, baseY, b.tipX, b.tipY);
    grad.addColorStop(0, '#2a6f14');
    grad.addColorStop(0.35, b.shade > 0.95 ? '#55b818' : '#3d9416');
    grad.addColorStop(0.78, b.shade > 0.95 ? '#8fe422' : '#6dc81e');
    grad.addColorStop(1, b.shade > 0.95 ? '#c6fb46' : '#a1ed2f');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.bx - b.w * 0.5, baseY);
    ctx.quadraticCurveTo(midX - b.w * 0.25, midY, b.tipX, b.tipY);
    ctx.quadraticCurveTo(midX + b.w * 0.35, midY, b.bx + b.w * 0.5, baseY);
    ctx.closePath();
    ctx.fill();

    // Subtle crisp sunlit ridge highlight
    ctx.strokeStyle = 'rgba(218, 255, 118, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(b.bx, baseY - 12);
    ctx.quadraticCurveTo(midX, midY, b.tipX, b.tipY + 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  width: number,
  angle: number,
  darkColor: string,
  lightColor: string,
  veinColor: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(-length * 0.4, 0, length * 0.6, 0);
  grad.addColorStop(0, darkColor);
  grad.addColorStop(0.55, lightColor);
  grad.addColorStop(1, veinColor);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-length * 0.48, 0);
  ctx.bezierCurveTo(-length * 0.15, -width * 0.95, length * 0.25, -width * 0.72, length * 0.54, 0);
  ctx.bezierCurveTo(length * 0.25, width * 0.72, -length * 0.15, width * 0.95, -length * 0.48, 0);
  ctx.closePath();
  ctx.fill();

  // Crisp edge outline for anime/painterly leaf read
  ctx.strokeStyle = 'rgba(10, 52, 12, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Central leaf midrib
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-length * 0.38, 0);
  ctx.quadraticCurveTo(0, -width * 0.08, length * 0.42, 0);
  ctx.stroke();

  ctx.restore();
}

function createLeafClusterTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const rng = makeSeededRng(9123);

  // Back shadow leaves for deep interior occlusion like Image 1
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rng() * 0.35;
    const dist = 26 + rng() * 44;
    const lx = 128 + Math.cos(a) * dist;
    const ly = 128 + Math.sin(a) * dist;
    drawLeaf(
      ctx,
      lx,
      ly,
      62 + rng() * 24,
      26 + rng() * 8,
      a + (rng() - 0.5) * 0.6,
      '#0b3e12',
      '#186a19',
      '#328f22'
    );
  }

  // Mid-layer rich emerald leaves
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.4;
    const dist = 16 + rng() * 52;
    const lx = 128 + Math.cos(a) * dist;
    const ly = 126 + Math.sin(a) * dist;
    drawLeaf(
      ctx,
      lx,
      ly,
      64 + rng() * 22,
      26 + rng() * 9,
      a + (rng() - 0.5) * 0.8,
      '#1a7218',
      '#46b81d',
      '#84e32a'
    );
  }

  // Top sunlit lime-chartreuse accent leaves
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const dist = rng() * 44;
    const lx = 128 + Math.cos(a) * dist;
    const ly = 114 + Math.sin(a) * dist * 0.8;
    drawLeaf(
      ctx,
      lx,
      ly,
      58 + rng() * 20,
      24 + rng() * 8,
      a,
      '#3ea61a',
      '#7ee020',
      '#bef944'
    );
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSingleLeafTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  drawLeaf(ctx, 64, 64, 98, 36, -0.25, '#2b8a16', '#72da1f', '#bef942');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBarkTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeSeededRng(3311);

  ctx.fillStyle = '#6c492d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const h = 24 + rng() * 68;
    const w = 2 + rng() * 5;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(58, 36, 20, 0.55)' : 'rgba(138, 98, 62, 0.42)';
    ctx.fillRect(x, y, w, h);
    ctx.fillRect(x, y - size, w, h);
  }

  return finalizeTexture(canvas, true, anisotropy, 2);
}

function createWoodPlankTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeSeededRng(7744);

  ctx.fillStyle = '#996438';
  ctx.fillRect(0, 0, size, size);

  const plankH = size / 6;
  for (let row = 0; row < 6; row++) {
    const y = row * plankH;
    const tone = (rng() - 0.5) * 18;
    ctx.fillStyle = `rgb(${152 + tone}, ${99 + tone * 0.7}, ${54 + tone * 0.4})`;
    ctx.fillRect(0, y, size, plankH - 3);

    // Wood grain lines
    for (let g = 0; g < 22; g++) {
      const gy = y + 4 + rng() * (plankH - 10);
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(72, 42, 20, 0.25)' : 'rgba(205, 148, 92, 0.22)';
      ctx.lineWidth = 1 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        size * 0.33,
        gy + (rng() - 0.5) * 8,
        size * 0.66,
        gy + (rng() - 0.5) * 8,
        size,
        gy
      );
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#472a14';
    ctx.fillRect(0, y + plankH - 3, size, 3);
  }

  return finalizeTexture(canvas, true, anisotropy, 2);
}

function createRoofShingleTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeSeededRng(8899);

  ctx.fillStyle = '#3b4f3a';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (rw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * rw + offset;
      const y = r * rh;
      const v = Math.floor((rng() - 0.5) * 20);
      ctx.fillStyle = `rgb(${62 + v}, ${84 + v}, ${58 + v})`;
      ctx.fillRect(x + 2, y + 2, rw - 4, rh - 4);

      ctx.fillStyle = 'rgba(25, 36, 24, 0.55)';
      ctx.fillRect(x, y + rh - 4, rw, 4);
    }
  }

  return finalizeTexture(canvas, true, anisotropy, 3);
}

function createStoneTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeSeededRng(5512);

  ctx.fillStyle = '#7e807b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 22 + rng() * 34;
    const h = 16 + rng() * 24;
    const shade = 108 + Math.floor(rng() * 44);
    ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 6})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 46, 44, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  return finalizeTexture(canvas, true, anisotropy, 2);
}

function createMistTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.4, 'rgba(232, 248, 255, 0.55)');
  grad.addColorStop(0.75, 'rgba(205, 238, 255, 0.16)');
  grad.addColorStop(1, 'rgba(205, 238, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 32, 8, 0.65)');
  grad.addColorStop(0.55, 'rgba(18, 46, 12, 0.28)');
  grad.addColorStop(1, 'rgba(18, 46, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createWorldTextures(renderer: THREE.WebGLRenderer): WorldTextures {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const meadow = createMeadowGround(anisotropy);
  const grassTuft = createGrassTuftTexture(anisotropy);
  const leafCluster = createLeafClusterTexture(anisotropy);
  const singleLeaf = createSingleLeafTexture(anisotropy);
  const bark = createBarkTexture(anisotropy);
  const woodPlank = createWoodPlankTexture(anisotropy);
  const roofShingle = createRoofShingleTexture(anisotropy);
  const stone = createStoneTexture(anisotropy);
  const mist = createMistTexture(anisotropy);
  const contactShadow = createContactShadowTexture();

  const all = [
    meadow.albedo,
    meadow.bump,
    grassTuft,
    leafCluster,
    singleLeaf,
    bark,
    woodPlank,
    roofShingle,
    stone,
    mist,
    contactShadow,
  ];

  return {
    groundAlbedo: meadow.albedo,
    groundBump: meadow.bump,
    grassTuft,
    leafCluster,
    singleLeaf,
    bark,
    woodPlank,
    roofShingle,
    stone,
    mist,
    contactShadow,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
