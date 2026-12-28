import * as THREE from 'three';
import { getAccessory, getOutfit, getSkin } from './catalog';
import { createSkinTexture } from './textures';
import { Loadout, PlayerRole, TeamSide } from './types';

export interface PlayerVisualRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gunPivot: THREE.Group;
  gunMuzzle: THREE.Object3D;
  nameSprite?: THREE.Sprite;
  capeMesh?: THREE.Mesh;
}

const skinTexCache = new Map<string, THREE.CanvasTexture>();

function getCachedSkinTex(skinId: string, maxAnisotropy: number): THREE.CanvasTexture {
  const cached = skinTexCache.get(skinId);
  if (cached) return cached;
  const tex = createSkinTexture(getSkin(skinId), maxAnisotropy);
  skinTexCache.set(skinId, tex);
  return tex;
}

/**
 * Builds a composite 3D weapon group (5 distinct silhouettes) with real PBR skin finishes.
 */
export function buildWeaponMesh(
  weaponId: string,
  skinId: string,
  maxAnisotropy: number,
): { group: THREE.Group; muzzle: THREE.Object3D } {
  const skin = getSkin(skinId);
  const skinTex = getCachedSkinTex(skinId, maxAnisotropy);
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: skinTex,
    color: new THREE.Color(skin.primaryColor).lerp(new THREE.Color('#ffffff'), 0.25),
    metalness: skin.metalness,
    roughness: skin.roughness,
    clearcoat: skin.pattern === 'gold' || skin.pattern === 'chrome' ? 0.65 : 0.15,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.secondaryColor),
    metalness: 0.72,
    roughness: 0.28,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.1,
    roughness: 0.85,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.emissiveColor),
    emissive: new THREE.Color(skin.emissiveColor),
    emissiveIntensity: 1.3,
    roughness: 0.25,
    metalness: 0.4,
  });

  const muzzle = new THREE.Object3D();

  // Common handle grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.13), gripMat);
  grip.position.set(0, -0.14, 0.08);
  grip.rotation.x = 0.22;
  group.add(grip);

  if (weaponId === 'bazuca') {
    // Heavy oversized pulse bazooka launcher
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.15, 16), bodyMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.08, -0.18);
    group.add(tube);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.28, 16), accentMat);
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, 0.08, -0.78);
    group.add(bell);

    const rearBell = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.22, 16), accentMat);
    rearBell.rotation.x = Math.PI / 2;
    rearBell.position.set(0, 0.08, 0.46);
    group.add(rearBell);

    const core = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.028, 8, 20), glowMat);
    core.position.set(0, 0.08, -0.45);
    group.add(core);

    muzzle.position.set(0, 0.08, -0.98);
  } else if (weaponId === 'escopeta') {
    // Chunky twin-barrel cannon shotgun
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.19, 0.56), bodyMat);
    receiver.position.set(0, 0.04, -0.05);
    group.add(receiver);

    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 12), accentMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.055, 0.07, -0.52);
    group.add(barrelL);

    const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 12), accentMat);
    barrelR.rotation.x = Math.PI / 2;
    barrelR.position.set(0.055, 0.07, -0.52);
    group.add(barrelR);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.26), gripMat);
    pump.position.set(0, -0.06, -0.34);
    group.add(pump);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.34), bodyMat);
    stock.position.set(0, -0.02, 0.36);
    group.add(stock);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.42), glowMat);
    strip.position.set(0, 0.145, -0.2);
    group.add(strip);

    muzzle.position.set(0, 0.07, -0.88);
  } else if (weaponId === 'sniper') {
    // Long high-power ballistic rifle with scope
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.62), bodyMat);
    receiver.position.set(0, 0.03, -0.02);
    group.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.98, 12), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, -0.78);
    group.add(barrel);

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.18), glowMat);
    brake.position.set(0, 0.06, -1.28);
    group.add(brake);

    const scopeMount = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.18), accentMat);
    scopeMount.position.set(0, 0.14, -0.06);
    group.add(scopeMount);

    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.44, 12), gripMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.21, -0.08);
    group.add(scope);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.36), bodyMat);
    stock.position.set(0, -0.02, 0.42);
    group.add(stock);

    muzzle.position.set(0, 0.06, -1.38);
  } else if (weaponId === 'smg') {
    // Compact rapid-fire SMG
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.46), bodyMat);
    receiver.position.set(0, 0.03, -0.08);
    group.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.34, 10), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, -0.46);
    group.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.1), gripMat);
    mag.position.set(0, -0.14, -0.16);
    mag.rotation.x = -0.18;
    group.add(mag);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.32), glowMat);
    topRail.position.set(0, 0.13, -0.1);
    group.add(topRail);

    muzzle.position.set(0, 0.05, -0.68);
  } else {
    // Default: Carabina de Impacto
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.56), bodyMat);
    receiver.position.set(0, 0.04, -0.06);
    group.add(receiver);

    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.38), accentMat);
    shroud.position.set(0, 0.05, -0.5);
    group.add(shroud);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.36, 12), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, -0.78);
    group.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.12), gripMat);
    mag.position.set(0, -0.13, -0.14);
    mag.rotation.x = -0.14;
    group.add(mag);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.32), bodyMat);
    stock.position.set(0, 0.0, 0.34);
    group.add(stock);

    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), glowMat);
    sight.position.set(0, 0.15, -0.08);
    group.add(sight);

    muzzle.position.set(0, 0.05, -1.0);
  }

  group.add(muzzle);
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return { group, muzzle };
}

/**
 * Builds a composite 3D player model (10+ parts) reflecting team colors,
 * goalkeeper gloves, outfit style, shoulder armor, cape, boot color,
 * head accessory, and equipped weapon + skin.
 */
export function buildPlayerModel(
  team: TeamSide,
  role: PlayerRole,
  loadout: Loadout,
  maxAnisotropy: number,
): PlayerVisualRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const outfit = getOutfit(loadout.outfitId);
  const accessory = getAccessory(loadout.accessoryId);

  const teamHex = team === 'blue' ? 0x1d4ed8 : 0xdc2626;
  const teamDarkHex = team === 'blue' ? 0x1e3a8a : 0x7f1d1d;
  const jerseyColor = role === 'gk' ? (team === 'blue' ? 0x06b6d4 : 0xf59e0b) : teamHex;

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyColor,
    roughness: 0.62,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(outfit.trimColor),
    roughness: 0.45,
    metalness: 0.3,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: teamDarkHex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd6a37c,
    roughness: 0.68,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(loadout.bootColor || '#f59e0b'),
    roughness: 0.38,
    metalness: 0.2,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: role === 'gk' ? 0xfacc15 : 0x1e293b,
    roughness: 0.55,
    metalness: 0.15,
  });

  // Left & Right Legs (pivoted at hip for running + voadora animation)
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.92, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.28), shortsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.38, 0.22), jerseyMat);
    sock.position.y = -0.62;
    sock.castShadow = true;
    leg.add(sock);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.16, 0.36), bootMat);
    boot.position.set(0, -0.85, -0.05);
    boot.castShadow = true;
    leg.add(boot);

    return leg;
  };

  const leftLeg = makeLeg(-0.18);
  const rightLeg = makeLeg(0.18);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso / Jersey
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.36), jerseyMat);
  torso.position.y = 1.32;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Outfit visual variations
  if (outfit.style === 'listrado') {
    for (const sx of [-0.19, 0, 0.19]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.79, 0.375), trimMat);
      stripe.position.set(sx, 1.32, 0);
      bodyGroup.add(stripe);
    }
  } else {
    // Chest band accent
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.375), trimMat);
    band.position.set(0, 1.44, 0);
    bodyGroup.add(band);
  }

  if (outfit.shoulderArmor) {
    const padGeo = new THREE.BoxGeometry(0.24, 0.18, 0.38);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.68,
      roughness: 0.28,
    });
    const leftPad = new THREE.Mesh(padGeo, padMat);
    leftPad.position.set(-0.4, 1.66, 0);
    leftPad.castShadow = true;
    const rightPad = new THREE.Mesh(padGeo, padMat);
    rightPad.position.set(0.4, 1.66, 0);
    rightPad.castShadow = true;
    bodyGroup.add(leftPad, rightPad);
  }

  let capeMesh: THREE.Mesh | undefined;
  if (outfit.cape) {
    capeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.92, 0.04),
      new THREE.MeshStandardMaterial({
        color: teamHex,
        roughness: 0.82,
        metalness: 0.05,
      }),
    );
    capeMesh.position.set(0, 1.24, 0.24);
    capeMesh.rotation.x = 0.12;
    capeMesh.castShadow = true;
    bodyGroup.add(capeMesh);
  }

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  head.position.y = 1.98;
  head.castShadow = true;
  bodyGroup.add(head);

  // Subtle dark eyes on front (-Z is forward!)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), eyeMat);
  eyeL.position.set(-0.1, 2.02, -0.22);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), eyeMat);
  eyeR.position.set(0.1, 2.02, -0.22);
  bodyGroup.add(eyeL, eyeR);

  // Equipped Head Accessory
  const accMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accessory.color),
    metalness: accessory.kind === 'coroa' || accessory.kind === 'capacete' ? 0.82 : 0.25,
    roughness: accessory.kind === 'coroa' ? 0.22 : 0.5,
  });

  if (accessory.kind === 'bone') {
    const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), accMat);
    capCrown.position.y = 2.24;
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.28), accMat);
    capBrim.position.set(0, 2.18, -0.28);
    bodyGroup.add(capCrown, capBrim);
  } else if (accessory.kind === 'capacete') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.54), accMat);
    helm.position.y = 2.14;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        metalness: 0.85,
        roughness: 0.15,
      }),
    );
    visor.position.set(0, 2.04, -0.28);
    bodyGroup.add(helm, visor);
  } else if (accessory.kind === 'oculos') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.13, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        metalness: 0.9,
        roughness: 0.15,
      }),
    );
    frame.position.set(0, 2.02, -0.24);
    bodyGroup.add(frame);
  } else if (accessory.kind === 'headset') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 16, Math.PI), accMat);
    band.position.y = 2.06;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), accMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.27, 2.02, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.27;
    bodyGroup.add(band, cupL, cupR);
  } else if (accessory.kind === 'coroa') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.12, 8), accMat);
    base.position.y = 2.26;
    bodyGroup.add(base);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), accMat);
      spike.position.set(Math.cos(a) * 0.2, 2.38, Math.sin(a) * 0.2);
      bodyGroup.add(spike);
    }
  } else {
    // Simple sculpted hair cap
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.14, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x261c15, roughness: 0.85 }),
    );
    hair.position.y = 2.22;
    bodyGroup.add(hair);
  }

  // Arms holding the gun forward
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.56), jerseyMat);
  armL.position.set(-0.32, 1.38, -0.26);
  armL.rotation.y = -0.35;
  armL.castShadow = true;

  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.52), jerseyMat);
  armR.position.set(0.36, 1.38, -0.22);
  armR.castShadow = true;

  const gloveL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), gloveMat);
  gloveL.position.set(-0.18, 1.36, -0.5);
  const gloveR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), gloveMat);
  gloveR.position.set(0.34, 1.36, -0.44);
  bodyGroup.add(armL, armR, gloveL, gloveR);

  // Weapon pivot
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.28, 1.4, -0.38);
  const { group: gunGroup, muzzle: gunMuzzle } = buildWeaponMesh(
    loadout.weaponId,
    loadout.skinId,
    maxAnisotropy,
  );
  gunGroup.scale.setScalar(0.92);
  gunPivot.add(gunGroup);
  bodyGroup.add(gunPivot);

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    gunPivot,
    gunMuzzle,
    capeMesh,
  };
}
