import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { getArena, getWeather } from './catalog';
import {
  createConcreteTexture,
  createNetTexture,
  createPitchTextures,
  createSkyGradientTexture,
} from './textures';
import { ArenaId, WeatherId } from './types';

export const PITCH_LENGTH = 56; // X axis: Blue goal at -28, Red goal at +28
export const PITCH_WIDTH = 34; // Z axis: -17 to +17
export const GOAL_WIDTH = 10.6; // Z span (-5.3 to +5.3)
export const GOAL_HEIGHT = 4.5;
export const GOAL_DEPTH = 3.2;

export interface BuiltArena {
  group: THREE.Group;
  rainSystem: THREE.InstancedMesh | null;
  rainDummyData: { x: number; y: number; z: number; speed: number }[];
  shaftMeshes: THREE.Mesh[];
  reflectorMesh: Reflector | null;
  skyMesh: THREE.Mesh;
  pitchMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Custom GLSL volumetric light shaft shader (additive soft beam cones from floodlights).
 */
function createVolumetricShaftMaterial(colorHex: string, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.6);
        float verticalFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float alpha = fresnel * verticalFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function buildGoal(
  side: 'blue' | 'red',
  netTex: THREE.CanvasTexture,
): THREE.Group {
  const g = new THREE.Group();
  const xSign = side === 'blue' ? -1 : 1;
  const xGoalLine = xSign * (PITCH_LENGTH / 2);
  const accentColor = side === 'blue' ? 0x3b82f6 : 0xef4444;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.45,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.5,
  });

  const postR = 0.22;
  const zHalf = GOAL_WIDTH / 2;

  // Front white goal posts & crossbar
  const postL = new THREE.Mesh(
    new THREE.CylinderGeometry(postR, postR, GOAL_HEIGHT, 12),
    postMat,
  );
  postL.position.set(xGoalLine, GOAL_HEIGHT / 2, -zHalf);
  postL.castShadow = true;

  const postRMesh = postL.clone();
  postRMesh.position.z = zHalf;

  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(postR, postR, GOAL_WIDTH + postR * 2, 12),
    postMat,
  );
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(xGoalLine, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  // Glowing team accent bar along back top edge
  const backX = xGoalLine + xSign * GOAL_DEPTH;
  const accentBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, GOAL_WIDTH + 0.3),
    rimMat,
  );
  accentBar.position.set(backX, GOAL_HEIGHT, 0);

  // Rear support stanchions
  const supportL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, GOAL_HEIGHT, 8),
    rimMat,
  );
  supportL.position.set(backX, GOAL_HEIGHT / 2, -zHalf);
  const supportR = supportL.clone();
  supportR.position.z = zHalf;

  // Translucent woven nets
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    roughness: 0.85,
    depthWrite: false,
  });

  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT), netMat);
  backNet.position.set(backX, GOAL_HEIGHT / 2, 0);
  backNet.rotation.y = Math.PI / 2;

  const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT), netMat);
  sideNetL.position.set(xGoalLine + xSign * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -zHalf);

  const sideNetR = sideNetL.clone();
  sideNetR.position.z = zHalf;

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH), netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(xGoalLine + xSign * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);

  g.add(postL, postRMesh, crossbar, accentBar, supportL, supportR, backNet, sideNetL, sideNetR, topNet);
  return g;
}

/**
 * Builds the complete selected 3D arena with all 6 requested graphical elements:
 * 1. InstancedMesh procedural seating/crowd/trusses/trees/grass/rain
 * 2. PBR textures (grass, concrete, lines, net, metal)
 * 3. Planar reflections (Three.js Reflector)
 * 4. Emissive accents calibrated for selective Bloom
 * 5. Volumetric light shafts (custom GLSL)
 * 6. Weather-driven sky dome & lighting rig
 */
export function buildArena(
  arenaId: ArenaId,
  weatherId: WeatherId,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BuiltArena {
  const arenaDef = getArena(arenaId);
  const weather = getWeather(weatherId);
  const group = new THREE.Group();
  const shaftMeshes: THREE.Mesh[] = [];
  const disposable: { dispose: () => void }[] = [];

  // 1. Sky Dome
  const skyTex = createSkyGradientTexture(weather.skyTop, weather.skyHorizon);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyGeo = new THREE.SphereGeometry(220, 24, 16);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);
  disposable.push(skyTex, skyMat, skyGeo);

  // Outer ground expanse so arena never floats in a void
  const outerGeo = new THREE.CircleGeometry(190, 48);
  const outerMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'estadio_nuvens' ? 0x2f4b34 : 0x252d36,
    roughness: 0.92,
    metalness: 0.04,
  });
  const outerGround = new THREE.Mesh(outerGeo, outerMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.18;
  outerGround.receiveShadow = true;
  group.add(outerGround);
  disposable.push(outerGeo, outerMat);

  // 2. Main Pitch with PBR green grass + WHITE lines + BLUE left / RED right sides
  const pitchTex = createPitchTextures(maxAnisotropy);
  const pitchGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 8, PITCH_WIDTH + 8);
  const pitchMaterial = new THREE.MeshStandardMaterial({
    map: pitchTex.map,
    roughnessMap: pitchTex.roughnessMap,
    bumpMap: pitchTex.bumpMap,
    bumpScale: 0.04,
    roughness: weather.rain ? 0.36 : 0.84,
    metalness: weather.rain ? 0.14 : 0.02,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMaterial);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0.02;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);
  disposable.push(pitchTex.map, pitchTex.roughnessMap, pitchTex.bumpMap, pitchGeo, pitchMaterial);

  // 3. Planar Reflections (Three.js Reflector) — wet reflective concourse apron & puddles!
  let reflectorMesh: Reflector | null = null;
  if (!isSoftwareGl && weather.reflectionOpacity > 0.05) {
    const refGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 18, PITCH_WIDTH + 18);
    reflectorMesh = new Reflector(refGeo, {
      clipBias: 0.004,
      textureWidth: 256,
      textureHeight: 256,
      color: weather.rain ? 0x6f8ca3 : 0x5c6b78,
    });
    reflectorMesh.rotation.x = -Math.PI / 2;
    reflectorMesh.position.y = -0.02;
    group.add(reflectorMesh);
    disposable.push(refGeo);

    // Subtle glossy overlay on the pitch apron so planar reflection blends cleanly
    const puddleOverlayGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 16, PITCH_WIDTH + 16);
    const puddleOverlayMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 1 - weather.reflectionOpacity * 0.45,
      roughness: weather.rain ? 0.15 : 0.5,
      metalness: 0.25,
      depthWrite: false,
    });
    const puddleOverlay = new THREE.Mesh(puddleOverlayGeo, puddleOverlayMat);
    puddleOverlay.rotation.x = -Math.PI / 2;
    puddleOverlay.position.y = -0.005;
    group.add(puddleOverlay);
    disposable.push(puddleOverlayGeo, puddleOverlayMat);
  }

  // Team Perimeter Advertising Boards (Blue on left side, Red on right side!)
  const boardGeo = new THREE.BoxGeometry(PITCH_LENGTH / 2 + 2.5, 1.35, 0.45);
  const blueBoardMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.35,
  });
  const redBoardMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.35,
  });

  const makeBoardPair = (z: number) => {
    const b = new THREE.Mesh(boardGeo, blueBoardMat);
    b.position.set(-PITCH_LENGTH / 4 - 1.5, 0.68, z);
    const r = new THREE.Mesh(boardGeo, redBoardMat);
    r.position.set(PITCH_LENGTH / 4 + 1.5, 0.68, z);
    group.add(b, r);
  };
  makeBoardPair(-(PITCH_WIDTH / 2 + 3.2));
  makeBoardPair(PITCH_WIDTH / 2 + 3.2);

  // End-line boards behind goals
  const endBoardGeo = new THREE.BoxGeometry(0.45, 1.35, PITCH_WIDTH + 6.4);
  const blueEnd = new THREE.Mesh(endBoardGeo, blueBoardMat);
  blueEnd.position.set(-(PITCH_LENGTH / 2 + 3.8), 0.68, 0);
  const redEnd = new THREE.Mesh(endBoardGeo, redBoardMat);
  redEnd.position.set(PITCH_LENGTH / 2 + 3.8, 0.68, 0);
  group.add(blueEnd, redEnd);
  disposable.push(boardGeo, endBoardGeo, blueBoardMat, redBoardMat);

  // 4. Goals (Blue left, Red right)
  const netTex = createNetTexture();
  group.add(buildGoal('blue', netTex));
  group.add(buildGoal('red', netTex));
  disposable.push(netTex);

  // 5. Instanced Stadium Bowl & Distinct Arena Architecture!
  const concreteTex = createConcreteTexture(maxAnisotropy);
  const bowlMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: new THREE.Color(arenaDef.primaryColor),
    roughness: 0.78,
    metalness: 0.14,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(arenaDef.secondaryColor),
    roughness: 0.34,
    metalness: 0.78,
  });
  disposable.push(concreteTex, bowlMat, steelMat);

  // Instanced stadium seats / crowd around the perimeter (blue side vs red side!)
  const tierCount = arenaDef.roofType === 'open_terrace' ? 4 : 6;
  const segments = arenaDef.roofType === 'octagonal' ? 48 : 64;
  const totalSeats = tierCount * segments;
  const seatGeo = new THREE.BoxGeometry(3.2, 1.0, 2.2);
  const seatMat = new THREE.MeshStandardMaterial({
    roughness: 0.7,
    metalness: 0.1,
  });
  const instSeats = new THREE.InstancedMesh(seatGeo, seatMat, totalSeats);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const colA = new THREE.Color(arenaDef.seatBaseA);
  const colB = new THREE.Color(arenaDef.seatBaseB);
  const colNeutral = new THREE.Color(0xcbd5e1);

  let idx = 0;
  for (let t = 0; t < tierCount; t++) {
    const radX = PITCH_LENGTH / 2 + 10 + t * 2.55;
    const radZ = PITCH_WIDTH / 2 + 9.5 + t * 2.55;
    const y = 1.4 + t * 1.9;
    for (let s = 0; s < segments; s++) {
      const ang = (s / segments) * Math.PI * 2;
      const sx = Math.cos(ang) * radX;
      const sz = Math.sin(ang) * radZ;
      dummy.position.set(sx, y, sz);
      dummy.lookAt(0, y, 0);
      const scaleJitter = 0.92 + Math.sin(s * 3.1 + t) * 0.08;
      dummy.scale.set(scaleJitter, 1.0, 1.0);
      dummy.updateMatrix();
      instSeats.setMatrixAt(idx, dummy.matrix);

      // Color tint: Blue team fans on left, Red team fans on right, neutral mix!
      const isNeutral = (s + t) % 5 === 0;
      if (isNeutral) {
        color.copy(colNeutral);
      } else if (sx < 0) {
        color.copy(colA).offsetHSL(0, 0, ((s * 7 + t) % 3) * 0.05 - 0.05);
      } else {
        color.copy(colB).offsetHSL(0, 0, ((s * 7 + t) % 3) * 0.05 - 0.05);
      }
      instSeats.setColorAt(idx, color);
      idx++;
    }
  }
  instSeats.instanceMatrix.needsUpdate = true;
  if (instSeats.instanceColor) instSeats.instanceColor.needsUpdate = true;
  instSeats.receiveShadow = true;
  instSeats.computeBoundingSphere();
  group.add(instSeats);
  disposable.push(seatGeo, seatMat);

  // Distinct Arena Roof / Upper Structure
  if (arenaDef.roofType === 'curved') {
    // Arena Maracanã Solar — sweeping white oval canopy ring
    const canopyGeo = new THREE.TorusGeometry(46, 5.2, 8, 56);
    const canopy = new THREE.Mesh(canopyGeo, bowlMat);
    canopy.rotation.x = Math.PI / 2;
    canopy.scale.set(1.06, 0.78, 0.25);
    canopy.position.y = 14.2;
    group.add(canopy);
    disposable.push(canopyGeo);

    // Coastal palm / cypress silhouettes outside
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.45, 7, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafGeo = new THREE.ConeGeometry(2.6, 5.2, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.85 });
    const treeCount = 28;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2;
      const dist = 62 + (i % 3) * 8;
      const sc = 0.85 + (i % 4) * 0.14;
      dummy.position.set(Math.cos(a) * dist * 1.12, 3.2 * sc, Math.sin(a) * dist * 0.86);
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.y = 7.4 * sc;
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    group.add(trunks, leaves);
    disposable.push(trunkGeo, trunkMat, leafGeo, leafMat);
  } else if (arenaDef.roofType === 'octagonal') {
    // Coliseu Metropolitano — giant steel arches & glowing LED ribbon ring
    const archGeo = new THREE.TorusGeometry(39, 1.4, 8, 40, Math.PI);
    const archA = new THREE.Mesh(archGeo, steelMat);
    archA.position.set(0, 1.2, -26);
    const archB = archA.clone();
    archB.position.z = 26;
    group.add(archA, archB);
    disposable.push(archGeo);

    const ribbonGeo = new THREE.TorusGeometry(45, 0.65, 6, 8);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.0,
      roughness: 0.25,
    });
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.rotation.x = Math.PI / 2;
    ribbon.scale.set(1.06, 0.82, 1);
    ribbon.position.y = 13.5;
    group.add(ribbon);
    disposable.push(ribbonGeo, ribbonMat);
  } else if (arenaDef.roofType === 'open_terrace') {
    // Estádio das Nuvens — dramatic highland mountain ring surrounding open pitch
    const mGeo = new THREE.ConeGeometry(28, 38, 7);
    const mMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.92,
      metalness: 0.05,
    });
    const mInst = new THREE.InstancedMesh(mGeo, mMat, 18);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const dist = 104 + (i % 3) * 18;
      dummy.position.set(Math.cos(a) * dist, 15, Math.sin(a) * dist * 0.9);
      dummy.rotation.set(0, a * 2, 0);
      dummy.scale.set(1.1 + (i % 3) * 0.25, 0.8 + (i % 4) * 0.24, 1.0);
      dummy.updateMatrix();
      mInst.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.58, 0.12, 0.26 + (i % 3) * 0.05);
      mInst.setColorAt(i, color);
    }
    mInst.computeBoundingSphere();
    group.add(mInst);
    disposable.push(mGeo, mMat);
  } else {
    // Domo de Cristal — geodesic glass-and-steel translucent semi-open dome ribs
    const ribGeo = new THREE.TorusGeometry(48, 0.9, 8, 40, Math.PI);
    for (let i = 0; i < 5; i++) {
      const rib = new THREE.Mesh(ribGeo, steelMat);
      rib.position.y = 0;
      rib.rotation.y = (i / 5) * Math.PI;
      rib.scale.set(1.06, 0.62, 1.0);
      group.add(rib);
    }
    const domeGlassGeo = new THREE.SphereGeometry(
      47.5,
      24,
      12,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.42,
    );
    const domeGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa5d8ff,
      transparent: true,
      opacity: 0.18,
      roughness: 0.12,
      metalness: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const domeGlass = new THREE.Mesh(domeGlassGeo, domeGlassMat);
    domeGlass.scale.set(1.06, 0.62, 0.82);
    domeGlass.position.y = 1.5;
    group.add(domeGlass);
    disposable.push(ribGeo, domeGlassGeo, domeGlassMat);
  }

  // 6. Instanced Corner Grass Tufts around the pitch apron
  const tuftGeo = new THREE.ConeGeometry(0.16, 0.48, 4);
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x3b8c42, roughness: 0.9 });
  const tuftCount = 120;
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = (Math.random() - 0.5) * (PITCH_LENGTH + 4);
    const z = side * (PITCH_WIDTH / 2 + 1.1 + Math.random() * 1.4);
    dummy.position.set(x, 0.18, z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.setScalar(0.8 + Math.random() * 0.55);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.32, 0.45, 0.28 + Math.random() * 0.1);
    tufts.setColorAt(i, color);
  }
  tufts.computeBoundingSphere();
  group.add(tufts);
  disposable.push(tuftGeo, tuftMat);

  // 7. 4 Corner Floodlight Towers + Volumetric Light Shafts (GLSL)
  const towerPositions: [number, number][] = [
    [-36, -24],
    [36, -24],
    [-36, 24],
    [36, 24],
  ];
  const poleGeo = new THREE.CylinderGeometry(0.45, 0.72, 24, 8);
  const headGeo = new THREE.BoxGeometry(5.6, 2.2, 0.9);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(weather.id === 'tarde' ? '#ffd7a1' : '#e0f2fe'),
    emissiveIntensity: weather.id === 'noite' ? 1.8 : 0.9,
    roughness: 0.2,
  });
  const shaftGeo = new THREE.ConeGeometry(13, 36, 16, 1, true);
  shaftGeo.translate(0, -18, 0);

  for (const [tx, tz] of towerPositions) {
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.set(tx, 12, tz);
    group.add(pole);

    const head = new THREE.Mesh(headGeo, lampMat);
    head.position.set(tx, 23.8, tz);
    head.lookAt(0, 0, 0);
    group.add(head);

    const shaftMat = createVolumetricShaftMaterial(
      weather.id === 'tarde' ? '#ffcf8a' : '#dbeafe',
      weather.shaftOpacity,
    );
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(tx, 23.4, tz);
    const dir = new THREE.Vector3(-tx, -23.4, -tz).normalize();
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    shaft.renderOrder = 10;
    group.add(shaft);
    shaftMeshes.push(shaft);
    disposable.push(shaftMat);
  }
  disposable.push(poleGeo, headGeo, lampMat, shaftGeo);

  // 8. Instanced Rain System (active only during 'chuvoso')
  let rainSystem: THREE.InstancedMesh | null = null;
  const rainDummyData: { x: number; y: number; z: number; speed: number }[] = [];
  if (weather.rain) {
    const rainCount = 420;
    const dropGeo = new THREE.BoxGeometry(0.05, 1.35, 0.05);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xcbe3f8,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    rainSystem = new THREE.InstancedMesh(dropGeo, dropMat, rainCount);
    for (let i = 0; i < rainCount; i++) {
      rainDummyData.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 34,
        z: (Math.random() - 0.5) * 65,
        speed: 26 + Math.random() * 14,
      });
    }
    rainSystem.frustumCulled = false;
    group.add(rainSystem);
    disposable.push(dropGeo, dropMat);
  }

  return {
    group,
    rainSystem,
    rainDummyData,
    shaftMeshes,
    reflectorMesh,
    skyMesh,
    pitchMaterial,
    dispose: () => {
      disposable.forEach((d) => d.dispose());
    },
  };
}
