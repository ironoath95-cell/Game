import * as THREE from 'three';
import type { EnemyKind } from './dungeonGen';
import type { WeaponKind } from './types';

function makeBox(
  w: number,
  h: number,
  d: number,
  color: THREE.ColorRepresentation,
  roughness = 0.65,
  metalness = 0.08,
  emissive?: THREE.ColorRepresentation,
  emissiveIntensity = 0,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive ?? 0x000000,
    emissiveIntensity,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  weaponAnchor: THREE.Group;
  shieldRing: THREE.Mesh;
  hasteAura: THREE.Mesh;
  setWeaponVisual: (kind: WeaponKind, accentHex: string) => void;
  setArmorAccent: (accentHex: string) => void;
}

export function createHeroRig(contactShadowTex: THREE.Texture): HeroRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.08, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0.82,
    }),
  );
  shieldRing.rotation.x = Math.PI / 2;
  shieldRing.position.y = 0.85;
  shieldRing.visible = false;
  root.add(shieldRing);

  const hasteAura = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.05, 24),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  hasteAura.rotation.x = -Math.PI / 2;
  hasteAura.position.y = 0.04;
  hasteAura.visible = false;
  root.add(hasteAura);

  const body = new THREE.Group();
  root.add(body);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.55, 0);
  const lLegMesh = makeBox(0.28, 0.55, 0.3, 0x334155, 0.85, 0.05);
  lLegMesh.position.y = -0.275;
  const lBoot = makeBox(0.3, 0.16, 0.34, 0x451a03, 0.9, 0.02);
  lBoot.position.set(0, -0.47, 0.03);
  leftLeg.add(lLegMesh, lBoot);
  body.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.55, 0);
  const rLegMesh = makeBox(0.28, 0.55, 0.3, 0x334155, 0.85, 0.05);
  rLegMesh.position.y = -0.275;
  const rBoot = makeBox(0.3, 0.16, 0.34, 0x451a03, 0.9, 0.02);
  rBoot.position.set(0, -0.47, 0.03);
  rightLeg.add(rLegMesh, rBoot);
  body.add(rightLeg);

  const torso = makeBox(0.66, 0.72, 0.4, 0x1e293b, 0.72, 0.15);
  torso.position.y = 0.92;
  body.add(torso);

  const chestPlateMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.78,
  });
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.46, 0.46), chestPlateMat);
  chestPlate.position.y = 1.01;
  chestPlate.castShadow = true;
  chestPlate.receiveShadow = true;
  body.add(chestPlate);

  const chestEmblem = makeBox(0.2, 0.2, 0.06, 0x10b981, 0.2, 0.4, 0x10b981, 0.8);
  chestEmblem.position.set(0, 1.02, 0.24);
  body.add(chestEmblem);

  const belt = makeBox(0.72, 0.12, 0.44, 0x78350f, 0.8, 0.1);
  belt.position.y = 0.62;
  body.add(belt);
  const buckle = makeBox(0.18, 0.15, 0.08, 0xeab308, 0.22, 0.9);
  buckle.position.set(0, 0.62, 0.22);
  body.add(buckle);

  const quiver = makeBox(0.22, 0.48, 0.18, 0x7c2d12, 0.88, 0.05);
  quiver.position.set(0.16, 1.12, -0.26);
  quiver.rotation.z = -0.35;
  body.add(quiver);
  const arrowTips = makeBox(0.16, 0.14, 0.12, 0xe2e8f0, 0.3, 0.7);
  arrowTips.position.set(0.25, 1.37, -0.26);
  arrowTips.rotation.z = -0.35;
  body.add(arrowTips);

  const cape = makeBox(0.58, 0.82, 0.06, 0x065f46, 0.92, 0.0);
  cape.position.set(0, 0.9, -0.25);
  cape.rotation.x = 0.2;
  body.add(cape);

  const head = new THREE.Group();
  head.position.y = 1.3;
  const skull = makeBox(0.54, 0.54, 0.54, 0xe6b89c, 0.78, 0.0);
  skull.position.y = 0.27;
  head.add(skull);

  const helmMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.3,
    metalness: 0.82,
  });
  const helmTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.6), helmMat);
  helmTop.position.set(0, 0.46, 0);
  helmTop.castShadow = true;
  head.add(helmTop);

  const helmBand = makeBox(0.62, 0.09, 0.62, 0xeab308, 0.25, 0.88);
  helmBand.position.set(0, 0.38, 0);
  head.add(helmBand);

  const eyeL = makeBox(0.1, 0.08, 0.04, 0x0f172a, 0.4, 0.1);
  eyeL.position.set(-0.12, 0.24, 0.27);
  const eyeR = makeBox(0.1, 0.08, 0.04, 0x0f172a, 0.4, 0.1);
  eyeR.position.set(0.12, 0.24, 0.27);
  head.add(eyeL, eyeR);
  body.add(head);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 1.18, 0);
  const lPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.38), chestPlateMat);
  lPauldron.position.y = 0.02;
  lPauldron.castShadow = true;
  const lArmMesh = makeBox(0.24, 0.56, 0.26, 0x334155, 0.8, 0.1);
  lArmMesh.position.y = -0.26;
  const lHand = makeBox(0.24, 0.18, 0.26, 0xe6b89c, 0.78, 0.0);
  lHand.position.y = -0.52;
  leftArm.add(lPauldron, lArmMesh, lHand);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 1.18, 0);
  const rPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.38), chestPlateMat);
  rPauldron.position.y = 0.02;
  rPauldron.castShadow = true;
  const rArmMesh = makeBox(0.24, 0.56, 0.26, 0x334155, 0.8, 0.1);
  rArmMesh.position.y = -0.26;
  const rHand = makeBox(0.24, 0.18, 0.26, 0xe6b89c, 0.78, 0.0);
  rHand.position.y = -0.52;
  rightArm.add(rPauldron, rArmMesh, rHand);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0, -0.5, 0.14);
  weaponAnchor.rotation.x = Math.PI / 2 - 0.3;
  rightArm.add(weaponAnchor);
  body.add(rightArm);

  const setWeaponVisual = (kind: WeaponKind, accentHex: string) => {
    while (weaponAnchor.children.length > 0) {
      const child = weaponAnchor.children.pop()!;
      child.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).geometry.dispose();
          const m = (o as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
    }
    const accent = new THREE.Color(accentHex);

    const grip = makeBox(0.08, 0.42, 0.08, 0x5c3719, 0.88, 0.05);
    grip.position.y = 0.08;
    weaponAnchor.add(grip);

    if (kind === 'sword') {
      const guard = makeBox(0.36, 0.08, 0.12, 0xeab308, 0.25, 0.9);
      guard.position.y = 0.28;
      const blade = makeBox(0.14, 1.05, 0.06, 0xe2e8f0, 0.18, 0.92, accent, 0.35);
      blade.position.y = 0.84;
      const tip = makeBox(0.1, 0.16, 0.05, accent, 0.16, 0.9, accent, 0.65);
      tip.position.y = 1.4;
      weaponAnchor.add(guard, blade, tip);
    } else if (kind === 'axe') {
      const shaft = makeBox(0.09, 1.15, 0.09, 0x5c3719, 0.85, 0.05);
      shaft.position.y = 0.56;
      const headMain = makeBox(0.46, 0.42, 0.1, 0x94a3b8, 0.22, 0.88);
      headMain.position.set(0.16, 1.0, 0);
      const edge = makeBox(0.12, 0.5, 0.08, accent, 0.18, 0.92, accent, 0.55);
      edge.position.set(0.4, 1.0, 0);
      weaponAnchor.add(shaft, headMain, edge);
    } else if (kind === 'hammer') {
      const shaft = makeBox(0.1, 1.25, 0.1, 0x451a03, 0.85, 0.05);
      shaft.position.y = 0.58;
      const block = makeBox(0.48, 0.4, 0.62, 0x475569, 0.32, 0.8);
      block.position.y = 1.15;
      const trim = makeBox(0.52, 0.16, 0.66, accent, 0.22, 0.88, accent, 0.55);
      trim.position.y = 1.15;
      weaponAnchor.add(shaft, block, trim);
    } else {
      const guard = makeBox(0.24, 0.06, 0.16, 0x1e293b, 0.35, 0.8);
      guard.position.y = 0.28;
      const blade = makeBox(0.08, 1.32, 0.05, 0xf8fafc, 0.14, 0.95, accent, 0.55);
      blade.position.y = 0.96;
      weaponAnchor.add(guard, blade);
    }
  };

  const setArmorAccent = (accentHex: string) => {
    chestPlateMat.color.set(accentHex).lerp(new THREE.Color(0x64748b), 0.45);
    helmMat.color.set(accentHex).lerp(new THREE.Color(0x475569), 0.5);
    (cape.material as THREE.MeshStandardMaterial).color
      .set(accentHex)
      .lerp(new THREE.Color(0x0f172a), 0.35);
    (chestEmblem.material as THREE.MeshStandardMaterial).color.set(accentHex);
    (chestEmblem.material as THREE.MeshStandardMaterial).emissive.set(accentHex);
  };

  setWeaponVisual('sword', '#cbd5e1');

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    weaponAnchor,
    shieldRing,
    hasteAura,
    setWeaponVisual,
    setArmorAccent,
  };
}

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  coreMat?: THREE.MeshStandardMaterial;
  telegraph?: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
}

export function createEnemyRig(kind: EnemyKind, contactShadowTex: THREE.Texture): EnemyRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadowScale =
    kind === 'boss' ? 4.0 : kind === 'miniboss' ? 2.8 : kind === 'guardian' ? 2.0 : kind === 'spider' ? 1.8 : 1.5;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowScale, shadowScale),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  let telegraph: THREE.Mesh | undefined;
  let coreMat: THREE.MeshStandardMaterial | undefined;

  if (kind === 'zombie') {
    const legL = makeBox(0.24, 0.55, 0.26, 0x334155, 0.88, 0.0);
    legL.position.y = -0.275;
    leftLeg.position.set(-0.16, 0.55, 0);
    leftLeg.add(legL);

    const legR = makeBox(0.24, 0.55, 0.26, 0x334155, 0.88, 0.0);
    legR.position.y = -0.275;
    rightLeg.position.set(0.16, 0.55, 0);
    rightLeg.add(legR);

    const torso = makeBox(0.58, 0.68, 0.34, 0x1e6068, 0.9, 0.0);
    torso.position.y = 0.89;
    const head = makeBox(0.5, 0.5, 0.5, 0x5c8c4a, 0.82, 0.0);
    head.position.y = 1.48;
    const eyeL = makeBox(0.1, 0.08, 0.05, 0x10b981, 0.2, 0.1, 0x10b981, 1.3);
    eyeL.position.set(-0.12, 1.5, 0.26);
    const eyeR = makeBox(0.1, 0.08, 0.05, 0x10b981, 0.2, 0.1, 0x10b981, 1.3);
    eyeR.position.set(0.12, 1.5, 0.26);

    leftArm.position.set(-0.42, 1.16, 0.08);
    leftArm.rotation.x = -1.25;
    const armL = makeBox(0.22, 0.56, 0.22, 0x5c8c4a, 0.82, 0.0);
    armL.position.y = -0.24;
    leftArm.add(armL);

    rightArm.position.set(0.42, 1.16, 0.08);
    rightArm.rotation.x = -1.25;
    const armR = makeBox(0.22, 0.56, 0.22, 0x5c8c4a, 0.82, 0.0);
    armR.position.y = -0.24;
    rightArm.add(armR);

    body.add(leftLeg, rightLeg, torso, head, eyeL, eyeR, leftArm, rightArm);
  } else if (kind === 'skeleton') {
    // Armored Skeleton with iron helm & buckler shield
    const legL = makeBox(0.14, 0.62, 0.14, 0xe2e8f0, 0.72, 0.05);
    legL.position.y = -0.31;
    leftLeg.position.set(-0.15, 0.62, 0);
    leftLeg.add(legL);

    const legR = makeBox(0.14, 0.62, 0.14, 0xe2e8f0, 0.72, 0.05);
    legR.position.y = -0.31;
    rightLeg.position.set(0.15, 0.62, 0);
    rightLeg.add(legR);

    const spine = makeBox(0.44, 0.62, 0.28, 0x475569, 0.35, 0.78);
    spine.position.y = 0.92;
    const skull = makeBox(0.48, 0.48, 0.48, 0xf1f5f9, 0.68, 0.05);
    skull.position.y = 1.48;
    const helm = makeBox(0.54, 0.24, 0.54, 0x64748b, 0.3, 0.82);
    helm.position.y = 1.66;
    const eyeL = makeBox(0.1, 0.1, 0.05, 0xef4444, 0.2, 0.0, 0xef4444, 1.5);
    eyeL.position.set(-0.11, 1.48, 0.25);
    const eyeR = makeBox(0.1, 0.1, 0.05, 0xef4444, 0.2, 0.0, 0xef4444, 1.5);
    eyeR.position.set(0.11, 1.48, 0.25);

    leftArm.position.set(-0.34, 1.15, 0.08);
    const armL = makeBox(0.14, 0.52, 0.14, 0xe2e8f0, 0.7, 0.05);
    armL.position.y = -0.26;
    const shield = makeBox(0.36, 0.46, 0.08, 0x334155, 0.32, 0.82);
    shield.position.set(-0.12, -0.24, 0.14);
    leftArm.add(armL, shield);

    rightArm.position.set(0.34, 1.15, 0.08);
    rightArm.rotation.x = -1.4;
    const armR = makeBox(0.14, 0.52, 0.14, 0xe2e8f0, 0.7, 0.05);
    armR.position.y = -0.26;
    const bowWood = makeBox(0.08, 0.66, 0.12, 0x7c2d12, 0.85, 0.05);
    bowWood.position.set(0, -0.48, 0.16);
    const bowStr = makeBox(0.03, 0.6, 0.03, 0xf8fafc, 0.5, 0.0);
    bowStr.position.set(0, -0.48, 0.06);
    rightArm.add(armR, bowWood, bowStr);

    body.add(leftLeg, rightLeg, spine, skull, helm, eyeL, eyeR, leftArm, rightArm);
  } else if (kind === 'spider') {
    // Cave Spider: wide blocky carapace, 8 splayed legs, glowing crimson eyes
    const abdomen = makeBox(0.66, 0.42, 0.72, 0x1e293b, 0.65, 0.15);
    abdomen.position.set(0, 0.36, -0.28);
    const thorax = makeBox(0.5, 0.34, 0.46, 0x0f172a, 0.6, 0.18);
    thorax.position.set(0, 0.32, 0.28);
    const eyeL = makeBox(0.1, 0.1, 0.05, 0xef4444, 0.15, 0.0, 0xef4444, 2.2);
    eyeL.position.set(-0.14, 0.38, 0.52);
    const eyeR = makeBox(0.1, 0.1, 0.05, 0xef4444, 0.15, 0.0, 0xef4444, 2.2);
    eyeR.position.set(0.14, 0.38, 0.52);
    const fang = makeBox(0.14, 0.08, 0.08, 0x22c55e, 0.2, 0.1, 0x22c55e, 1.2);
    fang.position.set(0, 0.22, 0.52);

    const offsets = [-0.26, -0.05, 0.16, 0.36];
    offsets.forEach((oz, idx) => {
      const l = makeBox(0.58, 0.09, 0.09, 0x334155, 0.75, 0.12);
      l.position.set(-0.46, 0.2, oz);
      l.rotation.z = 0.45;
      const r = makeBox(0.58, 0.09, 0.09, 0x334155, 0.75, 0.12);
      r.position.set(0.46, 0.2, oz);
      r.rotation.z = -0.45;
      if (idx % 2 === 0) {
        leftLeg.add(l, r);
      } else {
        rightLeg.add(l, r);
      }
    });

    body.add(abdomen, thorax, eyeL, eyeR, fang, leftLeg, rightLeg);
  } else if (kind === 'guardian') {
    // Dungeon Guardian: hovering stone & cyan-prism sentinel construct
    const chassis = makeBox(0.92, 0.92, 0.92, 0x334155, 0.38, 0.65);
    chassis.position.y = 1.28;
    const eye = makeBox(0.38, 0.38, 0.14, 0x38bdf8, 0.1, 0.2, 0x38bdf8, 2.5);
    eye.position.set(0, 1.3, 0.48);
    coreMat = eye.material as THREE.MeshStandardMaterial;

    const finTop = makeBox(0.26, 0.36, 0.58, 0x0ea5e9, 0.28, 0.72, 0x0284c7, 0.6);
    finTop.position.y = 1.9;
    const finBot = makeBox(0.26, 0.32, 0.58, 0x0ea5e9, 0.28, 0.72, 0x0284c7, 0.6);
    finBot.position.y = 0.66;

    const plateL = makeBox(0.18, 0.52, 0.44, 0x475569, 0.3, 0.85);
    plateL.position.set(-0.68, 1.28, 0);
    leftArm.add(plateL);
    const plateR = makeBox(0.18, 0.52, 0.44, 0x475569, 0.3, 0.85);
    plateR.position.set(0.68, 1.28, 0);
    rightArm.add(plateR);

    body.add(chassis, eye, finTop, finBot, leftArm, rightArm);
  } else if (kind === 'creeper') {
    const leg1 = makeBox(0.24, 0.42, 0.24, 0x16a34a, 0.85, 0.0);
    leg1.position.set(-0.18, 0.21, 0.18);
    const leg2 = makeBox(0.24, 0.42, 0.24, 0x16a34a, 0.85, 0.0);
    leg2.position.set(0.18, 0.21, 0.18);
    leftLeg.add(leg1, leg2);

    const leg3 = makeBox(0.24, 0.42, 0.24, 0x15803d, 0.85, 0.0);
    leg3.position.set(-0.18, 0.21, -0.18);
    const leg4 = makeBox(0.24, 0.42, 0.24, 0x15803d, 0.85, 0.0);
    leg4.position.set(0.18, 0.21, -0.18);
    rightLeg.add(leg3, leg4);

    const torso = makeBox(0.52, 0.88, 0.34, 0x22c55e, 0.8, 0.0);
    torso.position.y = 0.86;
    const head = makeBox(0.54, 0.54, 0.54, 0x4ade80, 0.78, 0.0);
    head.position.y = 1.54;
    const eyeL = makeBox(0.12, 0.12, 0.04, 0x052e16, 0.5, 0.0);
    eyeL.position.set(-0.12, 1.6, 0.27);
    const eyeR = makeBox(0.12, 0.12, 0.04, 0x052e16, 0.5, 0.0);
    eyeR.position.set(0.12, 1.6, 0.27);
    const mouth = makeBox(0.18, 0.18, 0.04, 0x052e16, 0.5, 0.0);
    mouth.position.set(0, 1.44, 0.27);

    telegraph = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 3.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    telegraph.rotation.x = -Math.PI / 2;
    telegraph.position.y = 0.05;
    telegraph.visible = false;
    root.add(telegraph);

    body.add(leftLeg, rightLeg, torso, head, eyeL, eyeR, mouth);
  } else {
    // Mini-boss or Final Boss (Obsidian Warden)
    const s = kind === 'boss' ? 1.6 : 1.16;
    body.scale.setScalar(s);

    const stoneColor = kind === 'boss' ? 0x261f33 : 0x3b3540;
    const glowColor = kind === 'boss' ? 0xef4444 : 0xf59e0b;

    const legL = makeBox(0.42, 0.68, 0.44, stoneColor, 0.72, 0.25);
    legL.position.y = -0.34;
    leftLeg.position.set(-0.32, 0.68, 0);
    leftLeg.add(legL);

    const legR = makeBox(0.42, 0.68, 0.44, stoneColor, 0.72, 0.25);
    legR.position.y = -0.34;
    rightLeg.position.set(0.32, 0.68, 0);
    rightLeg.add(legR);

    const torso = makeBox(1.18, 1.05, 0.78, stoneColor, 0.62, 0.32);
    torso.position.y = 1.2;
    const core = makeBox(0.42, 0.42, 0.84, glowColor, 0.2, 0.2, glowColor, 2.2);
    core.position.y = 1.24;
    coreMat = core.material as THREE.MeshStandardMaterial;

    const head = makeBox(0.62, 0.56, 0.6, stoneColor, 0.58, 0.36);
    head.position.y = 1.98;
    const visor = makeBox(0.44, 0.14, 0.08, glowColor, 0.2, 0.2, glowColor, 2.4);
    visor.position.set(0, 2.0, 0.31);

    // Crown trim on mini-boss / horns on Obsidian Warden
    if (kind === 'miniboss') {
      const crown = makeBox(0.68, 0.16, 0.66, 0xeab308, 0.22, 0.9, 0xd97706, 0.45);
      crown.position.y = 2.3;
      body.add(crown);
    } else {
      const hornL = makeBox(0.18, 0.54, 0.18, 0x94a3b8, 0.3, 0.82);
      hornL.position.set(-0.44, 2.3, 0);
      hornL.rotation.z = 0.4;
      const hornR = makeBox(0.18, 0.54, 0.18, 0x94a3b8, 0.3, 0.82);
      hornR.position.set(0.44, 2.3, 0);
      hornR.rotation.z = -0.4;
      body.add(hornL, hornR);
    }

    leftArm.position.set(-0.82, 1.62, 0);
    const pL = makeBox(0.48, 0.42, 0.56, 0x475569, 0.42, 0.65);
    const armL = makeBox(0.34, 0.92, 0.38, stoneColor, 0.68, 0.3);
    armL.position.y = -0.46;
    leftArm.add(pL, armL);

    rightArm.position.set(0.82, 1.62, 0);
    const pR = makeBox(0.48, 0.42, 0.56, 0x475569, 0.42, 0.65);
    const armR = makeBox(0.34, 0.92, 0.38, stoneColor, 0.68, 0.3);
    armR.position.y = -0.46;
    const shaft = makeBox(0.14, 1.45, 0.14, 0x475569, 0.35, 0.78);
    shaft.position.set(0, -0.7, 0.45);
    shaft.rotation.x = Math.PI / 2;
    const hammer = makeBox(0.56, 0.56, 0.78, 0x1e1b24, 0.32, 0.82, glowColor, 0.65);
    hammer.position.set(0, -0.7, 1.15);
    rightArm.add(pR, armR, shaft, hammer);

    telegraph = new THREE.Mesh(
      new THREE.RingGeometry(0.6, kind === 'boss' ? 5.0 : 3.2, 32),
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    telegraph.rotation.x = -Math.PI / 2;
    telegraph.position.y = 0.05;
    telegraph.visible = false;
    root.add(telegraph);

    body.add(leftLeg, rightLeg, torso, core, head, visor, leftArm, rightArm);
  }

  const materials: THREE.MeshStandardMaterial[] = [];
  const baseColors: THREE.Color[] = [];
  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = (o as THREE.Mesh).material;
      if (m instanceof THREE.MeshStandardMaterial) {
        materials.push(m);
        baseColors.push(m.color.clone());
      }
    }
  });

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    coreMat,
    telegraph,
    materials,
    baseColors,
  };
}

export function createChestModel(
  sideTex: THREE.Texture,
  topTex: THREE.Texture,
  rarity: 'rare' | 'unique' | 'legendary',
  contactShadowTex: THREE.Texture,
) {
  const root = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(rarity === 'legendary' ? 2.5 : 2.1, 1.7),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.5, metalness: 0.35 });
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.45, metalness: 0.4 });
  const trimColor = rarity === 'legendary' ? 0xfacc15 : rarity === 'unique' ? 0xeab308 : 0x3b82f6;
  const s = rarity === 'legendary' ? 1.24 : 1.0;

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.24 * s, 0.56 * s, 0.86 * s), sideMat);
  base.position.y = 0.28 * s;
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.56 * s, -0.43 * s);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.28 * s, 0.36 * s, 0.9 * s), [
    sideMat,
    sideMat,
    topMat,
    sideMat,
    sideMat,
    sideMat,
  ]);
  lid.position.set(0, 0.18 * s, 0.43 * s);
  lid.castShadow = true;
  lidPivot.add(lid);
  root.add(lidPivot);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(rarity === 'legendary' ? 0.34 : 0.18, rarity === 'legendary' ? 0.78 : 0.58, rarity === 'legendary' ? 6.5 : 4.2, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: trimColor,
      transparent: true,
      opacity: rarity === 'legendary' ? 0.38 : 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = rarity === 'legendary' ? 3.2 : 2.1;
  root.add(beam);

  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.65 * s, 1.02 * s, 24),
    new THREE.MeshBasicMaterial({
      color: trimColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.04;
  root.add(aura);

  return { root, lidPivot, beam, aura };
}

export function createPortalModel(accentHex: string, isStaircase: boolean) {
  const root = new THREE.Group();

  const plinth = makeBox(3.4, 0.3, 2.2, 0x262d36, 0.72, 0.2);
  plinth.position.y = 0.15;
  root.add(plinth);

  const pillarL = makeBox(0.55, 3.0, 0.65, 0x3b4450, 0.6, 0.25);
  pillarL.position.set(-1.2, 1.65, 0);
  const pillarR = makeBox(0.55, 3.0, 0.65, 0x3b4450, 0.6, 0.25);
  pillarR.position.set(1.2, 1.65, 0);
  const arch = makeBox(3.1, 0.58, 0.75, 0x475569, 0.52, 0.32);
  arch.position.set(0, 3.25, 0);
  root.add(pillarL, pillarR, arch);

  const runeTrim = makeBox(2.2, 0.14, 0.82, accentHex, 0.25, 0.5, accentHex, 1.6);
  runeTrim.position.set(0, 3.25, 0);
  root.add(runeTrim);

  if (isStaircase) {
    // Chunky descending voxel stone staircase inside the arch!
    for (let i = 0; i < 4; i++) {
      const step = makeBox(1.85, 0.18, 0.42, i % 2 === 0 ? 0x64748b : 0x475569, 0.75, 0.15);
      step.position.set(0, 0.12 + (3 - i) * 0.14, 0.65 - i * 0.38);
      root.add(step);
    }
  }

  const coreMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    roughness: 0.2,
  });
  const core = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.6), coreMat);
  core.position.set(0, 1.68, 0);
  root.add(core);

  const swirl = new THREE.Mesh(
    new THREE.TorusGeometry(0.7, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
    }),
  );
  swirl.position.set(0, 1.68, 0.08);
  root.add(swirl);

  return { root, core, coreMat, swirl, runeTrim };
}

export function createTorchModel(accentHex = '#f59e0b') {
  const root = new THREE.Group();
  const base = makeBox(0.32, 0.24, 0.32, 0x334155, 0.7, 0.35);
  base.position.y = 0.12;
  const post = makeBox(0.16, 1.05, 0.16, 0x5c3719, 0.88, 0.05);
  post.position.y = 0.7;
  const bowl = makeBox(0.34, 0.16, 0.34, 0x475569, 0.4, 0.78);
  bowl.position.y = 1.28;
  const flame = makeBox(0.22, 0.32, 0.22, accentHex, 0.1, 0.0, accentHex, 2.6);
  flame.position.y = 1.5;
  flame.castShadow = false;
  root.add(base, post, bowl, flame);
  return { root, flame };
}

export function createCrystalCluster(colorHex: string) {
  const root = new THREE.Group();
  const rock = makeBox(0.95, 0.3, 0.95, 0x262d38, 0.9, 0.1);
  rock.position.y = 0.15;
  root.add(rock);

  const c1 = makeBox(0.26, 1.15, 0.26, colorHex, 0.18, 0.25, colorHex, 1.6);
  c1.position.set(0, 0.65, 0);
  c1.rotation.z = 0.14;
  const c2 = makeBox(0.22, 0.82, 0.22, colorHex, 0.18, 0.25, colorHex, 1.3);
  c2.position.set(-0.28, 0.45, 0.18);
  c2.rotation.z = -0.32;
  c2.rotation.x = 0.16;
  const c3 = makeBox(0.2, 0.68, 0.2, colorHex, 0.18, 0.25, colorHex, 1.5);
  c3.position.set(0.28, 0.38, -0.14);
  c3.rotation.z = 0.36;
  c3.rotation.x = -0.14;
  root.add(c1, c2, c3);
  return root;
}

export function createCheckpointModel() {
  const root = new THREE.Group();
  const plinth = makeBox(1.4, 0.28, 1.4, 0x334155, 0.72, 0.25);
  plinth.position.y = 0.14;
  const pillar = makeBox(0.68, 0.95, 0.68, 0x475569, 0.62, 0.32);
  pillar.position.y = 0.74;
  const bowl = makeBox(0.95, 0.24, 0.95, 0xeab308, 0.28, 0.85);
  bowl.position.y = 1.28;
  const flame = makeBox(0.46, 0.62, 0.46, 0xfbbf24, 0.1, 0.0, 0xf59e0b, 2.8);
  flame.position.y = 1.72;
  flame.visible = false;
  flame.castShadow = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.35, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  root.add(plinth, pillar, bowl, flame, ring);
  return { root, flame, ring };
}

export function createMinecartModel() {
  const root = new THREE.Group();
  const hull = makeBox(1.15, 0.62, 1.55, 0x334155, 0.42, 0.78);
  hull.position.y = 0.48;
  const coal = makeBox(0.92, 0.22, 1.28, 0x1e293b, 0.92, 0.05);
  coal.position.y = 0.82;
  const gem = makeBox(0.26, 0.22, 0.26, 0x38bdf8, 0.18, 0.3, 0x38bdf8, 1.2);
  gem.position.set(0.18, 0.95, -0.15);
  const wGeo = new THREE.BoxGeometry(0.16, 0.26, 0.26);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.7 });
  [
    [-0.58, 0.14, 0.46],
    [0.58, 0.14, 0.46],
    [-0.58, 0.14, -0.46],
    [0.58, 0.14, -0.46],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(wGeo, wMat);
    wheel.position.set(wx, wy, wz);
    root.add(wheel);
  });
  root.add(hull, coal, gem);
  return root;
}

export function createSpikeTrapModel(plateTex: THREE.Texture) {
  const root = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 0.08, 1.72),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5, metalness: 0.6 }),
  );
  plate.position.y = 0.04;
  plate.receiveShadow = true;
  root.add(plate);

  const spikesGroup = new THREE.Group();
  const sGeo = new THREE.ConeGeometry(0.13, 0.72, 4);
  const sMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.92 });
  const coords = [-0.48, 0, 0.48];
  for (const x of coords) {
    for (const z of coords) {
      const sp = new THREE.Mesh(sGeo, sMat);
      sp.position.set(x, 0.36, z);
      sp.castShadow = true;
      spikesGroup.add(sp);
    }
  }
  spikesGroup.position.y = -0.68; // retracted underground by default
  root.add(spikesGroup);
  return { root, spikesGroup };
}

export function createPressurePlateModel() {
  const root = new THREE.Group();
  const pad = makeBox(1.25, 0.14, 1.25, 0xf59e0b, 0.4, 0.4, 0xd97706, 0.6);
  pad.position.y = 0.07;
  root.add(pad);
  return { root, pad };
}

export function createLockedGateModel() {
  const root = new THREE.Group();
  const frameL = makeBox(0.32, 2.8, 0.45, 0x334155, 0.4, 0.78);
  frameL.position.set(-0.84, 1.4, 0);
  const frameR = makeBox(0.32, 2.8, 0.45, 0x334155, 0.4, 0.78);
  frameR.position.set(0.84, 1.4, 0);
  const topBar = makeBox(2.0, 0.36, 0.48, 0x475569, 0.4, 0.78);
  topBar.position.set(0, 2.62, 0);

  const barsGroup = new THREE.Group();
  for (let i = -2; i <= 2; i++) {
    const bar = makeBox(0.1, 2.4, 0.12, 0x64748b, 0.3, 0.88);
    bar.position.set(i * 0.32, 1.25, 0);
    barsGroup.add(bar);
  }
  const lock = makeBox(0.46, 0.56, 0.28, 0xfacc15, 0.22, 0.9, 0xeab308, 1.4);
  lock.position.set(0, 1.25, 0);
  barsGroup.add(lock);

  root.add(frameL, frameR, topBar, barsGroup);
  return { root, barsGroup };
}
