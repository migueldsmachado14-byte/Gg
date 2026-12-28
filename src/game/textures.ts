import * as THREE from 'three';
import { WeaponSkinDef } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Generates PBR albedo + roughness + bump textures for the green football pitch
 * with crisp WHITE field lines, BLUE left side markings, and RED right side markings.
 */
export function createPitchTextures(maxAnisotropy: number) {
  const w = 1024;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);

  // Base mowed green striped grass
  const stripeCount = 16;
  const stripeW = w / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b6f36' : '#327c3d';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
  }

  // Subtle organic grass blade noise
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(22,60,24,0.16)' : 'rgba(92,168,88,0.13)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Distinct BLUE team side tint (left half) & RED team side tint (right half)
  const blueGrad = ctx.createLinearGradient(0, 0, w * 0.48, 0);
  blueGrad.addColorStop(0, 'rgba(30, 96, 224, 0.32)');
  blueGrad.addColorStop(0.55, 'rgba(30, 96, 224, 0.14)');
  blueGrad.addColorStop(1, 'rgba(30, 96, 224, 0)');
  ctx.fillStyle = blueGrad;
  ctx.fillRect(0, 0, w * 0.5, h);

  const redGrad = ctx.createLinearGradient(w, 0, w * 0.52, 0);
  redGrad.addColorStop(0, 'rgba(220, 46, 46, 0.32)');
  redGrad.addColorStop(0.55, 'rgba(220, 46, 46, 0.14)');
  redGrad.addColorStop(1, 'rgba(220, 46, 46, 0)');
  ctx.fillStyle = redGrad;
  ctx.fillRect(w * 0.5, 0, w * 0.5, h);

  // Colored perimeter turf strip (Blue on left, Red on right)
  const padX = 48;
  const padY = 44;
  ctx.fillStyle = 'rgba(29, 78, 216, 0.65)';
  ctx.fillRect(0, 0, padX - 8, h);
  ctx.fillRect(0, 0, w * 0.5, 16);
  ctx.fillRect(0, h - 16, w * 0.5, 16);

  ctx.fillStyle = 'rgba(185, 28, 28, 0.65)';
  ctx.fillRect(w - (padX - 8), 0, padX - 8, h);
  ctx.fillRect(w * 0.5, 0, w * 0.5, 16);
  ctx.fillRect(w * 0.5, h - 16, w * 0.5, 16);

  // Subtle penalty box team shading
  ctx.fillStyle = 'rgba(37, 99, 235, 0.18)';
  ctx.fillRect(padX, h * 0.2, 148, h * 0.6);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.18)';
  ctx.fillRect(w - padX - 148, h * 0.2, 148, h * 0.6);

  // Crisp WHITE pitch lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.lineCap = 'square';
  ctx.strokeRect(padX, padY, w - padX * 2, h - padY * 2);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(w / 2, padY);
  ctx.lineTo(w / 2, h - padY);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 76, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  // Left (Blue) penalty area & 6-yard box
  ctx.strokeRect(padX, h * 0.2, 148, h * 0.6);
  ctx.strokeRect(padX, h * 0.34, 56, h * 0.32);
  ctx.beginPath();
  ctx.arc(padX + 104, h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + 104, h / 2, 58, -0.78, 0.78);
  ctx.stroke();

  // Right (Red) penalty area & 6-yard box
  ctx.strokeRect(w - padX - 148, h * 0.2, 148, h * 0.6);
  ctx.strokeRect(w - padX - 56, h * 0.34, 56, h * 0.32);
  ctx.beginPath();
  ctx.arc(w - padX - 104, h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w - padX - 104, h / 2, 58, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  // Corner arcs
  const cR = 20;
  ctx.beginPath();
  ctx.arc(padX, padY, cR, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - padX, padY, cR, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - padX, h - padY, cR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, h - padY, cR, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // Roughness & bump canvas
  const [rCanvas, rCtx] = makeCanvas(512, 320);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, 512, 320);
  for (let i = 0; i < stripeCount; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#d8d8d8' : '#b8b8b8';
    rCtx.fillRect((i * 512) / stripeCount, 0, 512 / stripeCount + 1, 320);
  }
  for (let i = 0; i < 6500; i++) {
    const v = 175 + Math.floor(Math.random() * 75);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(Math.random() * 512, Math.random() * 320, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap: roughnessMap };
}

/**
 * Generates classic BLACK & WHITE paneled football ball PBR textures.
 */
export function createFootballTextures(maxAnisotropy: number) {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle leather grain
  for (let i = 0; i < 3200; i++) {
    const v = 225 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }

  // Draw crisp classic black pentagon patches distributed across sphere UV
  const patches: [number, number, number][] = [
    [64, 52, 28],
    [192, 52, 28],
    [320, 52, 28],
    [448, 52, 28],
    [128, 128, 30],
    [256, 128, 30],
    [384, 128, 30],
    [0, 128, 30],
    [512, 128, 30],
    [64, 204, 28],
    [192, 204, 28],
    [320, 204, 28],
    [448, 204, 28],
  ];

  const drawPentagon = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
  };

  // Seam connectors
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  for (let i = 0; i < patches.length; i++) {
    for (let j = i + 1; j < patches.length; j++) {
      const dx = patches[i][0] - patches[j][0];
      const dy = patches[i][1] - patches[j][1];
      if (Math.hypot(dx, dy) < 115) {
        ctx.beginPath();
        ctx.moveTo(patches[i][0], patches[i][1]);
        ctx.lineTo(patches[j][0], patches[j][1]);
        ctx.stroke();
      }
    }
  }

  for (const [cx, cy, r] of patches) {
    drawPentagon(cx, cy, r);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const [bCanvas, bCtx] = makeCanvas(256, 128);
  bCtx.fillStyle = '#dcdcdc';
  bCtx.fillRect(0, 0, 256, 128);
  bCtx.strokeStyle = '#606060';
  bCtx.lineWidth = 2;
  for (let i = 0; i < 256; i += 32) {
    bCtx.strokeRect(i, 0, 32, 64);
    bCtx.strokeRect(i, 64, 32, 64);
  }
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates procedural weapon skin texture based on skin pattern.
 */
export function createSkinTexture(skin: WeaponSkinDef, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, 256, 256);

  if (skin.pattern === 'camo') {
    const blobs = ['#2d3f26', '#60643d', '#1e281b', '#7d7a4f'];
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = blobs[i % blobs.length];
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * 256,
        Math.random() * 256,
        18 + Math.random() * 34,
        12 + Math.random() * 24,
        Math.random() * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else if (skin.pattern === 'carbon') {
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 16) {
        const offset = (y / 8) % 2 === 0 ? 0 : 8;
        ctx.fillStyle = '#27272a';
        ctx.fillRect((x + offset) % 256, y, 7, 7);
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect((x + offset + 2) % 256, y + 1, 3, 2);
      }
    }
  } else if (skin.pattern === 'gold' || skin.pattern === 'chrome') {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, skin.primaryColor);
    grad.addColorStop(0.5, skin.pattern === 'gold' ? '#fde047' : '#ffffff');
    grad.addColorStop(1, skin.secondaryColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    for (let i = 0; i < 256; i += 6) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (skin.pattern === 'flame') {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(0.5, '#ea580c');
    grad.addColorStop(1, '#facc15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(254,240,138,0.45)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 24);
      ctx.quadraticCurveTo(120, i * 24 + 14, 240, i * 24 - 6);
      ctx.lineTo(256, i * 24 + 10);
      ctx.lineTo(0, i * 24 + 18);
      ctx.fill();
    }
  } else {
    // Brushed steel
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 256; i += 4) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 180, 256, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates woven net alpha texture for the goal nets.
 */
export function createNetTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates concrete PBR texture for stadium bowls & walkways.
 */
export function createConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#525b66';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const v = 70 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(30,41,59,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates crisp floating overhead name tag sprite.
 * In MATCH mode: ONLY player name is shown (never player ID!).
 */
export function createNameSprite(name: string, team: 'blue' | 'red', role: 'gk' | 'field'): THREE.Sprite {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);

  // Subtle dark pill background for guaranteed daylight/night readability
  ctx.fillStyle = team === 'blue' ? 'rgba(15, 36, 84, 0.88)' : 'rgba(92, 18, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 44, 10);
  ctx.fill();

  ctx.strokeStyle = team === 'blue' ? '#60a5fa' : '#f87171';
  ctx.lineWidth = 3;
  ctx.stroke();

  const label = role === 'gk' ? `${name} (GOL)` : name;
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.58, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/**
 * Soft radial contact shadow plane placed beneath players & ball.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Procedural sky dome gradient texture matching weather.
 */
export function createSkyGradientTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(0.75, horizonHex);
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
