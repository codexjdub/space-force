import * as THREE from 'three';
import { getShipDef, type DeckVariant, type DroneId, type HazardKind, type ShipId } from '../types';

export interface PlayerModelHandle {
  group: THREE.Group;
  thrusters: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  laserBeamGroup: THREE.Group;
  muzzlePoints: THREE.Vector3[];
}

export interface BossSubPartModel {
  id: string;
  mesh: THREE.Group;
  localOffset: THREE.Vector3;
}

export interface BossModelHandle {
  group: THREE.Group;
  spinParts: THREE.Object3D[];
  subParts: BossSubPartModel[];
  telegraphLines: THREE.Mesh[];
  beamMeshes: THREE.Mesh[];
  specialLane: THREE.Mesh | null;
  specialLaser: THREE.Mesh | null;
  specialRing: THREE.Mesh | null;
}

// Cached shared geometries for frequently spawned objects
let starGeometryCache: THREE.ExtrudeGeometry | null = null;

function getStarGeometry(): THREE.ExtrudeGeometry {
  if (starGeometryCache) return starGeometryCache;
  const shape = new THREE.Shape();
  const points = 5;
  const outerR = 0.42;
  const innerR = 0.19;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  starGeometryCache = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  starGeometryCache.center();
  return starGeometryCache;
}

function makeMetallic(color: number, roughness = 0.34, metalness = 0.72, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function makeGlow(color: number, intensity = 1.6, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.1,
    transparent: opacity < 1,
    opacity,
  });
}

export function createPlayerShipModel(shipId: ShipId): PlayerModelHandle {
  const def = getShipDef(shipId);
  const group = new THREE.Group();
  const thrusters: THREE.Mesh[] = [];

  const hullMat = shipId === 'valkyrie'
    ? makeMetallic(0xb8c5d9, 0.44, 0.62)
    : makeMetallic(def.primaryColor, 0.28, 0.78);
  const darkMat = makeMetallic(0x1e293b, 0.42, 0.65);
  const accentMat = makeMetallic(def.accentColor, 0.32, 0.6);
  const canopyMat = makeMetallic(0x0ea5e9, 0.12, 0.25, def.emissiveColor, 0.65);
  const glowMat = makeGlow(def.emissiveColor, 2.2);
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: def.emissiveColor,
    transparent: true,
    opacity: 0.92,
  });

  if (shipId === 'vanguard') {
    // Sleek central fuselage
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.55, 6), hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0.06, -0.72);
    group.add(nose);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 1.45), hullMat);
    body.position.set(0, 0.04, 0.12);
    group.add(body);

    // Cockpit canopy
    const canopy = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.5, 4, 8), canopyMat);
    canopy.rotation.x = Math.PI / 2;
    canopy.position.set(0, 0.22, -0.22);
    group.add(canopy);

    // Swept main wings
    const wingGeo = new THREE.BoxGeometry(2.35, 0.08, 0.65);
    const wings = new THREE.Mesh(wingGeo, hullMat);
    wings.position.set(0, 0, 0.25);
    group.add(wings);

    // Wing accent stripes
    for (const side of [-1, 1]) {
      const sweptTip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.09, 0.85), accentMat);
      sweptTip.position.set(side * 1.15, 0.02, 0.42);
      sweptTip.rotation.y = side * -0.26;
      group.add(sweptTip);

      // Wingtip missile rails
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.9, 6), darkMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 1.38, 0.02, 0.18);
      group.add(rail);

      const wingLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.5), glowMat);
      wingLight.position.set(side * 0.82, 0.07, 0.2);
      group.add(wingLight);

      // Tail fins
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.58), accentMat);
      fin.position.set(side * 0.46, 0.24, 0.56);
      fin.rotation.z = side * -0.32;
      group.add(fin);

      // Twin engine nacelles + exhaust cones
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.72, 8), darkMat);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(side * 0.28, 0.02, 0.78);
      group.add(engine);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.9, 8), thrusterMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.28, 0.02, 1.48);
      group.add(flame);
      thrusters.push(flame);
    }
  } else if (shipId === 'aegis') {
    // Heavy twin-hull armored gunship
    const centerHull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 1.85), hullMat);
    centerHull.position.set(0, 0.08, 0.05);
    group.add(centerHull);

    const prow = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 0.75, 6), accentMat);
    prow.rotation.x = -Math.PI / 2;
    prow.position.set(0, 0.08, -1.05);
    group.add(prow);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.62), canopyMat);
    canopy.position.set(0, 0.3, -0.2);
    group.add(canopy);

    for (const side of [-1, 1]) {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 2.05), hullMat);
      boom.position.set(side * 0.92, 0.04, 0.12);
      group.add(boom);

      const cannonBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 8), darkMat);
      cannonBarrel.rotation.x = Math.PI / 2;
      cannonBarrel.position.set(side * 0.92, 0.08, -1.05);
      group.add(cannonBarrel);

      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.95), accentMat);
      shoulder.position.set(side * 1.32, 0.06, 0.3);
      group.add(shoulder);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 1.1), glowMat);
      strip.position.set(side * 0.92, 0.2, 0.15);
      group.add(strip);

      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.65, 8), darkMat);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(side * 0.56, 0.05, 1.04);
      group.add(engine);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.0, 8), thrusterMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.56, 0.05, 1.72);
      group.add(flame);
      thrusters.push(flame);
    }
  } else if (shipId === 'spectre') {
    // Spectre Phantom — stealth razor delta fighter
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.2, 4), hullMat);
    needle.rotation.x = -Math.PI / 2;
    needle.rotation.z = Math.PI / 4;
    needle.position.set(0, 0.06, -0.45);
    group.add(needle);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.85, 6), canopyMat);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.set(0, 0.22, -0.35);
    group.add(canopy);

    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 1.15), hullMat);
      blade.position.set(side * 0.78, 0.02, 0.22);
      blade.rotation.y = side * -0.42;
      group.add(blade);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 1.3), glowMat);
      trim.position.set(side * 0.86, 0.06, 0.22);
      trim.rotation.y = side * -0.42;
      group.add(trim);

      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.5), accentMat);
      winglet.position.set(side * 1.24, 0.16, 0.58);
      winglet.rotation.z = side * 0.28;
      group.add(winglet);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 8), thrusterMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.34, 0.02, 1.32);
      group.add(flame);
      thrusters.push(flame);
    }
    const centerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.15, 8), thrusterMat);
    centerFlame.rotation.x = Math.PI / 2;
    centerFlame.position.set(0, 0.04, 1.45);
    group.add(centerFlame);
    thrusters.push(centerFlame);
  } else if (shipId === 'valkyrie') {
    // VALKYRIE STRIKER: sleek white/magenta quad-wing X-lance energy fighter
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.85, 6), hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0.04, -0.75);
    group.add(nose);

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 1.65), hullMat);
    fuselage.position.set(0, 0.04, 0.25);
    group.add(fuselage);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), canopyMat);
    canopy.scale.set(0.8, 0.55, 1.9);
    canopy.position.set(0, 0.24, -0.15);
    group.add(canopy);

    for (const side of [-1, 1]) {
      // Upper & lower swept quad-wings
      const foreWing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.42), hullMat);
      foreWing.position.set(side * 0.92, 0.14, -0.05);
      foreWing.rotation.y = side * -0.32;
      foreWing.rotation.z = side * 0.14;
      group.add(foreWing);

      const aftWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.44), accentMat);
      aftWing.position.set(side * 0.86, -0.04, 0.58);
      aftWing.rotation.y = side * 0.24;
      aftWing.rotation.z = side * -0.14;
      group.add(aftWing);

      const railTip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.85, 6), makeGlow(0xe879f9, 1.9));
      railTip.rotation.x = Math.PI / 2;
      railTip.position.set(side * 1.48, 0.16, -0.35);
      group.add(railTip);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.0, 8), thrusterMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.24, 0.04, 1.48);
      group.add(flame);
      thrusters.push(flame);
    }
  } else {
    // TITAN DREADNOUGHT: colossal crimson/gold twin-prow battleship
    const coreDeck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 1.95), hullMat);
    coreDeck.position.set(0, 0.06, 0.15);
    group.add(coreDeck);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.72), accentMat);
    bridge.position.set(0, 0.34, 0.28);
    group.add(bridge);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.2), canopyMat);
    visor.position.set(0, 0.38, -0.06);
    group.add(visor);

    for (const side of [-1, 1]) {
      const prow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 2.25), hullMat);
      prow.position.set(side * 0.88, 0.02, -0.15);
      group.add(prow);

      const prowStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 1.65), accentMat);
      prowStripe.position.set(side * 0.88, 0.22, -0.25);
      group.add(prowStripe);

      const cannonPod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 6), makeMetallic(0xfacc15, 0.24, 0.84));
      cannonPod.rotation.x = Math.PI / 2;
      cannonPod.position.set(side * 0.88, 0.04, -1.45);
      group.add(cannonPod);

      const outWing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 1.15), accentMat);
      outWing.position.set(side * 1.44, 0, 0.35);
      group.add(outWing);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 8), thrusterMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.88, 0.02, 1.45);
      group.add(flame);
      thrusters.push(flame);
    }

    const centerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 8), thrusterMat);
    centerFlame.rotation.x = Math.PI / 2;
    centerFlame.position.set(0, 0.06, 1.6);
    group.add(centerFlame);
    thrusters.push(centerFlame);
  }

  // Energy Shield Dome (hidden unless shield is active)
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
  });
  const shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65, 1), shieldMat);
  const shieldInner = new THREE.Mesh(
    new THREE.SphereGeometry(1.56, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
  );
  shieldMesh.add(shieldInner);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // Orbital Laser Beam (hidden unless active)
  const laserBeamGroup = new THREE.Group();
  const beamLen = 28;
  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, beamLen, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  beamCore.rotation.x = Math.PI / 2;
  beamCore.position.z = -beamLen / 2 - 0.9;

  const beamHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.52, beamLen, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beamHalo.rotation.x = Math.PI / 2;
  beamHalo.position.z = -beamLen / 2 - 0.9;

  const beamOrigin = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 12, 12),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beamOrigin.position.z = -1.05;

  laserBeamGroup.add(beamCore, beamHalo, beamOrigin);
  laserBeamGroup.visible = false;
  group.add(laserBeamGroup);

  const muzzlePoints = [
    new THREE.Vector3(-0.32, 0.04, -1.2),
    new THREE.Vector3(0.32, 0.04, -1.2),
    new THREE.Vector3(-1.12, 0.04, -0.35),
    new THREE.Vector3(1.12, 0.04, -0.35),
  ];

  return { group, thrusters, shieldMesh, laserBeamGroup, muzzlePoints };
}

export type EnemyKind =
  | 'scout'
  | 'interceptor'
  | 'turret'
  | 'frigate'
  | 'mine'
  | 'sniper'
  | 'shielded'
  | 'carrier'
  | 'kamikaze'
  | 'beamCruiser'
  | 'splitter'
  | 'bomber'
  | 'cargo'
  | 'miniboss';

export function createEnemyModel(kind: EnemyKind): {
  group: THREE.Group;
  turretHead?: THREE.Object3D;
  spinPart?: THREE.Object3D;
  beamMesh?: THREE.Mesh;
  telegraphMesh?: THREE.Mesh;
} {
  const group = new THREE.Group();
  const armorSteel = makeMetallic(0x94a3b8, 0.36, 0.48, 0x1e293b, 0.22);
  const crimsonMat = makeMetallic(0xef4444, 0.32, 0.38, 0x991b1b, 0.34);
  const bronzeMat = makeMetallic(0xd97706, 0.34, 0.44, 0x78350f, 0.28);
  const violetMat = makeMetallic(0x7c3aed, 0.32, 0.42, 0x4c1d95, 0.32);
  const orangeGlow = makeGlow(0xfb923c, 2.1);
  const redGlow = makeGlow(0xf43f5e, 2.2);
  const cyanTrim = makeGlow(0xfde047, 1.8);
  const shieldGlow = makeGlow(0x38bdf8, 1.8, 0.55);

  if (kind === 'scout') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.32, 5), crimsonMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.46), armorSteel);
    wings.position.z = -0.08;
    group.add(wings);

    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.42), orangeGlow);
      tip.position.set(side * 0.76, 0.04, -0.06);
      group.add(tip);
    }

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.32), cyanTrim);
    eye.position.set(0, 0.16, 0.14);
    group.add(eye);
    return { group };
  }

  if (kind === 'interceptor') {
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 1.6), armorSteel);
    group.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.72, 4), crimsonMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 1.08;
    group.add(nose);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.65), crimsonMat);
      wing.position.set(side * 0.75, 0, 0.08);
      wing.rotation.y = side * 0.35;
      group.add(wing);

      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.95, 6), armorSteel);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 1.0, 0.02, 0.35);
      group.add(pod);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.52), orangeGlow);
      strip.position.set(side * 0.78, 0.08, 0.06);
      group.add(strip);
    }

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), cyanTrim);
    core.position.set(0, 0.2, 0.15);
    group.add(core);
    return { group };
  }

  if (kind === 'turret') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.16, 0.5, 8), armorSteel);
    base.position.y = -0.22;
    group.add(base);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.09, 6, 16), bronzeMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);

    const turretHead = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.44, 0.9), crimsonMat);
    dome.position.y = 0.24;
    turretHead.add(dome);

    const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), cyanTrim);
    sensor.position.set(0, 0.48, 0);
    turretHead.add(sensor);

    for (const side of [-0.22, 0.22]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 8), armorSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(side, 0.25, 0.7);
      turretHead.add(barrel);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), orangeGlow);
      tip.position.set(side, 0.25, 1.24);
      turretHead.add(tip);
    }

    group.add(turretHead);
    return { group, turretHead };
  }

  if (kind === 'frigate') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 2.6), armorSteel);
    group.add(hull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 1.82), crimsonMat);
    deck.position.set(0, 0.38, -0.1);
    group.add(deck);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.6), armorSteel);
    bridge.position.set(0, 0.64, -0.45);
    group.add(bridge);

    const bridgeLight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.14), cyanTrim);
    bridgeLight.position.set(0, 0.72, -0.14);
    group.add(bridgeLight);

    const reactor = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), orangeGlow);
    reactor.position.set(0, 0.48, 0.56);
    group.add(reactor);

    for (const side of [-1, 1]) {
      const sponson = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 1.6), bronzeMat);
      sponson.position.set(side * 1.08, 0.02, 0.2);
      group.add(sponson);

      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 8), armorSteel);
      gun.rotation.x = Math.PI / 2;
      gun.position.set(side * 1.08, 0.1, 1.18);
      group.add(gun);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), orangeGlow);
      tip.position.set(side * 1.08, 0.1, 1.62);
      group.add(tip);
    }
    return { group };
  }

  if (kind === 'sniper') {
    // Long-barrel Rail Sniper with bright magenta-crimson spine
    const railBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 2.2), armorSteel);
    group.add(railBody);

    const railSpine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 2.5), redGlow);
    railSpine.position.set(0, 0.18, 0.35);
    group.add(railSpine);

    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.55), violetMat);
      fin.position.set(side * 0.62, 0, -0.35);
      fin.rotation.y = side * -0.45;
      group.add(fin);
    }

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), cyanTrim);
    muzzle.position.set(0, 0.16, 1.52);
    group.add(muzzle);
    return { group };
  }

  if (kind === 'shielded') {
    // Heavy Aegis Cruiser wrapped in a shimmering cyan energy barrier ring
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 0.65, 6), bronzeMat);
    group.add(hull);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 1.85), armorSteel);
    topPlate.position.y = 0.25;
    group.add(topPlate);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), orangeGlow);
    core.position.set(0, 0.55, 0.15);
    group.add(core);

    const spinPart = new THREE.Group();
    const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.11, 8, 20), shieldGlow);
    shieldRing.rotation.x = Math.PI / 2;
    spinPart.add(shieldRing);
    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'carrier') {
    // Wide twin-bay Drone Carrier
    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.62, 2.2), armorSteel);
    group.add(mainHull);

    for (const side of [-1, 1]) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 2.45), violetMat);
      bay.position.set(side * 1.15, 0.1, 0.1);
      group.add(bay);

      const bayMouth = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.24), cyanTrim);
      bayMouth.position.set(side * 1.15, 0.08, 1.32);
      group.add(bayMouth);
    }

    const spinPart = new THREE.Group();
    spinPart.position.set(0, 0.55, -0.2);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.24), orangeGlow);
    spinPart.add(radar);
    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'kamikaze') {
    // Razor dart swarmer with glowing crimson nose & dive telegraph laser
    const dart = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.48, 4), crimsonMat);
    dart.rotation.x = Math.PI / 2;
    group.add(dart);
    const fins = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.42), makeMetallic(0xf97316, 0.3, 0.45));
    fins.position.set(0, 0, -0.25);
    group.add(fins);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), redGlow);
    core.position.set(0, 0.12, 0.2);
    group.add(core);
    const telegraphMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 16),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
    );
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.set(0, 0.1, 8.5);
    telegraphMesh.visible = false;
    group.add(telegraphMesh);
    return { group, telegraphMesh };
  }

  if (kind === 'beamCruiser') {
    // Heavy violet-armored beam gunship with vertical hyper-beam + telegraph corridor
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.58, 1.9), armorSteel);
    group.add(hull);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 2.2), violetMat);
      pod.position.set(side * 1.15, 0.04, 0.15);
      group.add(pod);
    }
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.6, 10), makeGlow(0xc084fc, 2.1));
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, 0.05, 1.05);
    group.add(emitter);

    const telegraphMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 22),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.set(0, 0.08, 12.2);
    telegraphMesh.visible = false;
    group.add(telegraphMesh);

    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 22, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    beamMesh.rotation.x = Math.PI / 2;
    beamMesh.position.set(0, 0.12, 12.2);
    beamMesh.visible = false;
    group.add(beamMesh);
    return { group, beamMesh, telegraphMesh };
  }

  if (kind === 'splitter') {
    // Emerald geometric tri-core hex swarmer that splits into 3 drones
    const spinPart = new THREE.Group();
    const emeraldMat = makeMetallic(0x10b981, 0.28, 0.5, 0x065f46, 0.38);
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.38, 6), emeraldMat);
    spinPart.add(hex);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), makeGlow(0x4ade80, 1.9));
      node.position.set(Math.cos(a) * 0.72, 0.08, Math.sin(a) * 0.72);
      spinPart.add(node);
    }
    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'bomber') {
    // Cloaking Stealth Bomber delta wing that drops cluster mines
    const cloakMat = makeMetallic(0x334155, 0.26, 0.62, 0x6366f1, 0.35);
    const wing = new THREE.Mesh(new THREE.ConeGeometry(1.42, 1.75, 3), cloakMat);
    wing.rotation.x = Math.PI / 2;
    wing.scale.set(1.2, 1, 0.25);
    group.add(wing);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.24), makeGlow(0x818cf8, 2.0));
    slit.position.set(0, 0.16, 0.1);
    group.add(slit);
    return { group };
  }

  if (kind === 'cargo') {
    // Golden Supply Convoy treasure freighter!
    const goldMat = makeMetallic(0xfacc15, 0.22, 0.85, 0xb45309, 0.38);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 1.35), goldMat);
    group.add(hull);
    for (const side of [-1, 1]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.5, 0.92), makeMetallic(0xfef08a, 0.25, 0.75));
      crate.position.set(side * 0.72, 0.36, 0);
      group.add(crate);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), makeGlow(0xfef08a, 2.5));
    beacon.position.set(0, 0.55, 0);
    group.add(beacon);
    return { group };
  }

  if (kind === 'miniboss') {
    // Sector Ace Mini-Boss: heavily armed swept ace interceptor!
    const aceMat = makeMetallic(0xdc2626, 0.26, 0.56, 0x7f1d1d, 0.42);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 2.4), armorSteel);
    group.add(hull);
    const wingSpan = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 1.15), aceMat);
    wingSpan.position.set(0, 0.05, -0.2);
    group.add(wingSpan);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 2.1), bronzeMat);
      pod.position.set(side * 1.65, 0.08, 0.35);
      group.add(pod);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.9), cyanTrim);
      glow.position.set(side * 1.65, 0.34, 0.25);
      group.add(glow);
    }
    const spinPart = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.12, 8, 18), redGlow);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.45;
    spinPart.add(halo);
    group.add(spinPart);
    return { group, spinPart };
  }

  // Pulse Mine
  const spinPart = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 0), armorSteel);
  spinPart.add(sphere);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.1, 8, 16), redGlow);
  belt.rotation.x = Math.PI / 2;
  spinPart.add(belt);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), cyanTrim);
  core.position.y = 0.48;
  spinPart.add(core);
  group.add(spinPart);
  return { group, spinPart };
}

export function createBossModel(stageId: number): BossModelHandle {
  const group = new THREE.Group();
  const spinParts: THREE.Object3D[] = [];
  const subParts: BossSubPartModel[] = [];
  const telegraphLines: THREE.Mesh[] = [];
  const beamMeshes: THREE.Mesh[] = [];

  const steelMat = makeMetallic(0x94a3b8, 0.34, 0.48, 0x1e293b, 0.22);
  const darkSteel = makeMetallic(0x64748b, 0.38, 0.46, 0x0f172a, 0.2);
  const redArmor = makeMetallic(0xef4444, 0.3, 0.36, 0x991b1b, 0.34);
  const amberArmor = makeMetallic(0xf59e0b, 0.32, 0.42, 0x92400e, 0.3);
  const coreGlow = makeGlow(
    stageId === 2 ? 0xfbbf24 : stageId === 3 ? 0xf43f5e : stageId === 4 ? 0xf97316 : stageId === 5 ? 0x38bdf8 : stageId === 6 ? 0xc084fc : 0xfb923c,
    2.4
  );

  const beamPalette: Record<number, { telegraph: number; outer: number; core: number }> = {
    1: { telegraph: 0xff3b30, outer: 0xff5722, core: 0xfff7ed },
    2: { telegraph: 0xf59e0b, outer: 0xf59e0b, core: 0xfef9c3 },
    3: { telegraph: 0xf43f5e, outer: 0xe11d48, core: 0xffe4e6 },
    4: { telegraph: 0xfacc15, outer: 0xf97316, core: 0xfefce8 },
    5: { telegraph: 0x38bdf8, outer: 0x0ea5e9, core: 0xe0f2fe },
    6: { telegraph: 0xc084fc, outer: 0x9333ea, core: 0xfaf5ff },
  };
  const bCol = beamPalette[stageId] ?? beamPalette[1];

  let specialLane: THREE.Mesh | null = null;
  let specialLaser: THREE.Mesh | null = null;
  let specialRing: THREE.Mesh | null = null;

  const createBeamPair = (xOffset: number, zStart: number): void => {
    const len = 26;
    const telegraph = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, len),
      new THREE.MeshBasicMaterial({
        color: bCol.telegraph,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    telegraph.rotation.x = -Math.PI / 2;
    telegraph.position.set(xOffset, 0.15, zStart + len / 2);
    telegraph.visible = false;
    group.add(telegraph);
    telegraphLines.push(telegraph);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.64, len, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: bCol.outer,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, len, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: bCol.core })
    );
    beam.add(beamCore);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(xOffset, 0.2, zStart + len / 2);
    beam.visible = false;
    group.add(beam);
    beamMeshes.push(beam);
  };

  if (stageId === 1) {
    // BOSS 1: AEGIS CARRIER
    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 3.2), steelMat);
    group.add(mainHull);

    const prow = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 1.4), redArmor);
    prow.position.set(0, 0.05, 2.0);
    group.add(prow);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 1.6), darkSteel);
    bridge.position.set(0, 0.68, -0.3);
    group.add(bridge);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 14), coreGlow);
    core.position.set(0, 0.45, 1.35);
    group.add(core);

    // Wing strut connectors
    const wingBar = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.35, 1.35), darkSteel);
    wingBar.position.set(0, -0.05, -0.1);
    group.add(wingBar);

    // 2 Destructible Wing Missile Pods
    for (const side of [-1, 1]) {
      const pod = new THREE.Group();
      const offset = new THREE.Vector3(side * 3.65, 0.15, 0.25);
      pod.position.copy(offset);

      const podBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.65, 2.15), redArmor);
      pod.add(podBody);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 8), steelMat);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(0, 0.05, 1.25);
      pod.add(emitter);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), coreGlow);
      glow.position.set(0, 0.38, 0);
      pod.add(glow);

      group.add(pod);
      subParts.push({ id: side < 0 ? 'left-pod' : 'right-pod', mesh: pod, localOffset: offset });
    }

    createBeamPair(0, 2.2);
  } else if (stageId === 2) {
    // BOSS 2: KRONOS DRILL-CRUISER
    const coreBody = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 1.1, 8), darkSteel);
    group.add(coreBody);

    const spinRing = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.28, 8, 24), amberArmor);
    ring.rotation.x = Math.PI / 2;
    spinRing.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.95), steelMat);
      tooth.position.set(Math.cos(a) * 2.95, 0, Math.sin(a) * 2.95);
      tooth.rotation.y = -a + Math.PI / 2;
      spinRing.add(tooth);
    }
    group.add(spinRing);
    spinParts.push(spinRing);

    const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), coreGlow);
    reactor.position.set(0, 0.65, 0);
    group.add(reactor);
    spinParts.push(reactor);

    // 2 Destructible Flak Batteries
    for (const side of [-1, 1]) {
      const flank = new THREE.Group();
      const offset = new THREE.Vector3(side * 3.8, 0.15, 0.5);
      flank.position.copy(offset);

      const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 2.2), steelMat);
      flank.add(box);
      const drill = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.45, 6), amberArmor);
      drill.rotation.x = Math.PI / 2;
      drill.position.set(0, 0, 1.65);
      flank.add(drill);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), coreGlow);
      cap.position.set(0, 0.45, 0);
      flank.add(cap);

      group.add(flank);
      subParts.push({ id: side < 0 ? 'left-drill' : 'right-drill', mesh: flank, localOffset: offset });
    }

    createBeamPair(0, 1.8);
  } else if (stageId === 3) {
    // BOSS 3: OMEGA DREADNOUGHT
    const centralFortress = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 3.6), darkSteel);
    group.add(centralFortress);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 2.4), redArmor);
    upperDeck.position.set(0, 0.75, -0.2);
    group.add(upperDeck);

    const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 8, 20), coreGlow);
    reactorRing.rotation.x = Math.PI / 2;
    reactorRing.position.set(0, 0.88, 0.8);
    group.add(reactorRing);
    spinParts.push(reactorRing);

    const omegaCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), coreGlow);
    omegaCore.position.set(0, 0.9, 0.8);
    group.add(omegaCore);
    spinParts.push(omegaCore);

    const wingBridge = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, 1.8), steelMat);
    wingBridge.position.set(0, 0, -0.25);
    group.add(wingBridge);

    for (const side of [-1, 1]) {
      const bastion = new THREE.Group();
      const offset = new THREE.Vector3(side * 4.2, 0.2, 0.6);
      bastion.position.copy(offset);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 2.7), redArmor);
      bastion.add(housing);
      const twinBarrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 8), steelMat);
      twinBarrelL.rotation.x = Math.PI / 2;
      twinBarrelL.position.set(-0.35, 0.05, 1.8);
      bastion.add(twinBarrelL);
      const twinBarrelR = twinBarrelL.clone();
      twinBarrelR.position.x = 0.35;
      bastion.add(twinBarrelR);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.24, 1.1), coreGlow);
      cell.position.set(0, 0.5, 0);
      bastion.add(cell);

      group.add(bastion);
      subParts.push({ id: side < 0 ? 'left-bastion' : 'right-bastion', mesh: bastion, localOffset: offset });
    }

    // Twin parallel beams!
    createBeamPair(-1.6, 1.9);
    createBeamPair(1.6, 1.9);
  } else if (stageId === 4) {
    // BOSS 4: SOLARIS FORGE (Orbital Plasma Harvester)
    const solarGlow = makeGlow(0xf97316, 2.6);
    const sunCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), solarGlow);
    sunCore.position.set(0, 0.55, 0.2);
    group.add(sunCore);
    spinParts.push(sunCore);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.2, 8, 24), amberArmor);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.45, 0.2);
    group.add(ring);
    spinParts.push(ring);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.65, 2.2), darkSteel);
    chassis.position.set(0, 0, -0.4);
    group.add(chassis);

    for (const side of [-1, 1]) {
      const collector = new THREE.Group();
      const offset = new THREE.Vector3(side * 4.0, 0.15, 0.4);
      collector.position.copy(offset);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.9), amberArmor);
      collector.add(panel);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.2, 8), solarGlow);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(0, 0.1, 1.5);
      collector.add(emitter);

      group.add(collector);
      subParts.push({ id: side < 0 ? 'left-collector' : 'right-collector', mesh: collector, localOffset: offset });
    }

    createBeamPair(-1.9, 1.8);
    createBeamPair(1.9, 1.8);
  } else if (stageId === 5) {
    // BOSS 5: BOREALIS LEVIATHAN (Cryo-Locked War Carrier)
    const iceMat = makeMetallic(0x38bdf8, 0.22, 0.55, 0x0369a1, 0.4);
    const cryoGlow = makeGlow(0x67e8f9, 2.4);

    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 3.8), steelMat);
    group.add(hull);

    const frostSpine = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.6, 6), iceMat);
    frostSpine.rotation.x = Math.PI / 2;
    frostSpine.position.set(0, 0.65, 0.4);
    group.add(frostSpine);

    const cryoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), cryoGlow);
    cryoCore.position.set(0, 0.9, 0.1);
    group.add(cryoCore);
    spinParts.push(cryoCore);

    const wingBeam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.45, 1.9), iceMat);
    wingBeam.position.set(0, 0, 0.1);
    group.add(wingBeam);

    for (const side of [-1, 1]) {
      const pod = new THREE.Group();
      const offset = new THREE.Vector3(side * 4.1, 0.2, 0.5);
      pod.position.copy(offset);

      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 1.0, 6), iceMat);
      pod.add(shell);
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 6), cryoGlow);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.05, 1.35);
      pod.add(nozzle);

      group.add(pod);
      subParts.push({ id: side < 0 ? 'left-cryo' : 'right-cryo', mesh: pod, localOffset: offset });
    }

    createBeamPair(0, 2.1);

    // Boss 5: Aimed Frost-Lance laser sight telegraph
    specialLaser = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 22),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    specialLaser.rotation.x = -Math.PI / 2;
    specialLaser.position.set(0, 0.25, 11);
    specialLaser.visible = false;
    group.add(specialLaser);
  } else {
    // BOSS 6: HYPERION SINGULARITY (Event Horizon Black Hole + 4 Actively Orbiting Pylons!)
    const voidMat = makeMetallic(0x6d28d9, 0.24, 0.6, 0x3b0764, 0.45);
    const quantumGlow = makeGlow(0xc084fc, 2.6);
    const goldTrim = makeGlow(0xfacc15, 2.0);

    // Dark Event Horizon center orb framed by glowing accretion torus rings
    const blackHole = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x090416 })
    );
    blackHole.position.set(0, 0.75, 0.2);
    group.add(blackHole);

    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.14, 8, 28), quantumGlow);
    innerHalo.rotation.x = Math.PI / 2;
    innerHalo.position.set(0, 0.72, 0.2);
    group.add(innerHalo);
    spinParts.push(innerHalo);

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.16, 8, 32), goldTrim);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(0, 0.6, 0.2);
    group.add(outerRing);
    spinParts.push(outerRing);

    const pylonDefs: Array<[string, number, number]> = [
      ['pylon-0', 4.1, 0],
      ['pylon-1', 0, 2.3],
      ['pylon-2', -4.1, 0],
      ['pylon-3', 0, -2.3],
    ];
    for (const [id, px, pz] of pylonDefs) {
      const pylon = new THREE.Group();
      const offset = new THREE.Vector3(px, 0.25, pz);
      pylon.position.copy(offset);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.1, 6), voidMat);
      pylon.add(body);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), goldTrim);
      crystal.position.y = 0.75;
      pylon.add(crystal);

      group.add(pylon);
      subParts.push({ id, mesh: pylon, localOffset: offset });
    }

    // Tri-beam emitter (outer pair + center)
    createBeamPair(-2.45, 1.9);
    createBeamPair(0, 1.9);
    createBeamPair(2.45, 1.9);

    specialRing = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.25, 36),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      })
    );
    specialRing.rotation.x = -Math.PI / 2;
    specialRing.position.set(0, 0.18, 0.2);
    specialRing.visible = false;
    group.add(specialRing);
  }

  // Boss 2 Ramming Lane telegraph & Boss 4 Solar Flare pulse ring
  if (stageId === 2) {
    specialLane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 14),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    specialLane.rotation.x = -Math.PI / 2;
    specialLane.position.set(0, 0.14, 7.6);
    specialLane.visible = false;
    group.add(specialLane);
  } else if (stageId === 4) {
    specialRing = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.75, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    specialRing.rotation.x = -Math.PI / 2;
    specialRing.position.set(0, 0.22, 0.2);
    specialRing.visible = false;
    group.add(specialRing);
  }

  return { group, spinParts, subParts, telegraphLines, beamMeshes, specialLane, specialLaser, specialRing };
}

export function createStarMesh(): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.52,
    metalness: 0.78,
    roughness: 0.2,
  });
  const mesh = new THREE.Mesh(getStarGeometry(), mat);
  mesh.rotation.x = -Math.PI * 0.36;
  return mesh;
}

export interface AstronautModelHandle {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  progressRing: THREE.Mesh;
  beamMesh: THREE.Mesh;
  figure: THREE.Group;
}

export function createAstronautModel(): AstronautModelHandle {
  const group = new THREE.Group();

  // Floating hexagonal rescue pad
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.95, 0.22, 6),
    makeMetallic(0x475569, 0.45, 0.65)
  );
  pad.position.y = -0.35;
  group.add(pad);

  // Cute 3D Astronaut figure
  const figure = new THREE.Group();
  const suitMat = makeMetallic(0xf1f5f9, 0.35, 0.25);
  const visorMat = makeMetallic(0xf59e0b, 0.12, 0.85, 0xd97706, 0.35);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.24), suitMat);
  torso.position.y = 0.08;
  figure.add(torso);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), makeMetallic(0x94a3b8, 0.4, 0.5));
  backpack.position.set(0, 0.1, -0.18);
  figure.add(backpack);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), suitMat);
  head.position.y = 0.45;
  figure.add(head);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), visorMat);
  visor.position.set(0, 0.46, 0.1);
  figure.add(visor);

  // Waving arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), suitMat);
    arm.position.set(side * 0.28, 0.24, 0);
    arm.rotation.z = side * -0.55;
    figure.add(arm);
  }
  group.add(figure);

  // Outer pulsing emerald rescue zone ring
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.08, 8, 28),
    makeGlow(0x22c55e, 2.2)
  );
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = -0.16;
  group.add(ringMesh);

  // Inner progress ring (scales up as rescue fills)
  const progressRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.32, 28),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    })
  );
  progressRing.rotation.x = -Math.PI / 2;
  progressRing.position.y = -0.12;
  progressRing.scale.set(0.01, 0.01, 1);
  group.add(progressRing);

  // Tractor beam cone (visible while player hovers over astronaut)
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 1.15, 2.4, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beamMesh.position.y = 1.05;
  beamMesh.visible = false;
  group.add(beamMesh);

  return { group, ringMesh, progressRing, beamMesh, figure };
}

export type PickupKind = 'overdrive' | 'repair' | 'shield' | 'laser' | 'bomb' | 'card';

export function createPickupMesh(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();
  const colorMap: Record<PickupKind, number> = {
    overdrive: 0x38bdf8,
    repair: 0x22c55e,
    shield: 0x0ea5e9,
    laser: 0xf43f5e,
    bomb: 0xf59e0b,
    card: 0xc084fc,
  };
  const color = colorMap[kind];

  if (kind === 'card') {
    const cardSlab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 1.02), makeGlow(0xa855f7, 2.0));
    cardSlab.rotation.x = -0.35;
    group.add(cardSlab);

    const goldBorder = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.08, 1.1),
      makeGlow(0xfacc15, 2.2)
    );
    goldBorder.rotation.x = -0.35;
    group.add(goldBorder);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.07, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    return group;
  }

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), makeGlow(color, 1.9));
  group.add(core);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.06, 8, 18),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 })
  );
  halo.rotation.x = Math.PI / 2;
  group.add(halo);

  return group;
}

export interface DroneModelHandle {
  group: THREE.Group;
  spinPart: THREE.Object3D;
  fieldRing: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
}

export function createDroneModel(id: DroneId): DroneModelHandle {
  const group = new THREE.Group();
  const hullMat = makeMetallic(0xe2e8f0, 0.28, 0.78);
  const darkMat = makeMetallic(0x334155, 0.4, 0.72);
  const spinPart = new THREE.Group();
  group.add(spinPart);

  let coreColor = 0x38bdf8;
  let ringColor = 0x38bdf8;
  let ringRadius = 0.72;

  if (id === 'aegis') {
    coreColor = 0x38bdf8;
    ringColor = 0x38bdf8;
    ringRadius = 0.82;

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.22, 6), hullMat);
    group.add(body);

    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 6), darkMat);
    group.add(trim);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), makeMetallic(0x0284c7, 0.3, 0.76));
      vane.position.set(Math.sin(a) * 0.44, 0, Math.cos(a) * 0.44);
      vane.rotation.y = a;
      spinPart.add(vane);
    }
  } else if (id === 'flak') {
    coreColor = 0xf97316;
    ringColor = 0xfb923c;
    ringRadius = 0.56;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.62), darkMat);
    group.add(chassis);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.34), makeMetallic(0xea580c, 0.28, 0.72));
    canopy.position.set(0, 0.12, -0.04);
    group.add(canopy);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.36), hullMat);
      wing.position.set(side * 0.34, 0, 0.06);
      wing.rotation.z = side * -0.18;
      group.add(wing);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.56, 6), makeMetallic(0xcbd5e1, 0.22, 0.85));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(side * 0.18, 0.02, -0.46);
      group.add(barrel);
    }

    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.08), makeGlow(0xfbbf24, 1.5));
    radar.position.set(0, 0.22, 0.12);
    spinPart.add(radar);
  } else {
    // salvage collector drone
    coreColor = 0xfacc15;
    ringColor = 0xfde047;
    ringRadius = 0.78;

    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.2, 8), makeMetallic(0x475569, 0.34, 0.76));
    group.add(saucer);

    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 16), makeMetallic(0xeab308, 0.26, 0.82));
    goldBand.rotation.x = Math.PI / 2;
    group.add(goldBand);

    for (const side of [-1, 1]) {
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.42), makeMetallic(0xf59e0b, 0.28, 0.8));
      prong.position.set(side * 0.38, 0, -0.22);
      prong.rotation.y = side * 0.25;
      spinPart.add(prong);
    }
  }

  const coreMat = makeGlow(coreColor, 1.9);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), coreMat);
  core.position.y = 0.16;
  group.add(core);

  const fieldRing = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius - 0.1, ringRadius, 22),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: id === 'aegis' ? 0.55 : 0.34,
      side: THREE.DoubleSide,
    })
  );
  fieldRing.rotation.x = -Math.PI / 2;
  fieldRing.position.y = -0.04;
  group.add(fieldRing);

  return { group, spinPart, fieldRing, coreMat };
}

export interface HazardModelHandle {
  group: THREE.Group;
  spinPart?: THREE.Object3D;
  beamMesh?: THREE.Mesh;
  telegraphMesh?: THREE.Mesh;
}

export function createHazardModel(kind: HazardKind, width = 3.2): HazardModelHandle {
  const group = new THREE.Group();

  if (kind === 'asteroidWall') {
    const rockMat = makeMetallic(0x78716c, 0.85, 0.15, 0x292524, 0.18);
    const spinPart = new THREE.Group();
    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), rockMat);
    mainRock.scale.set(1.15, 0.85, 1.0);
    spinPart.add(mainRock);
    const oreVein = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), makeGlow(0xf59e0b, 1.6));
    oreVein.position.set(0.45, 0.35, 0.25);
    spinPart.add(oreVein);
    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'laserGate') {
    const halfW = Math.max(1.4, width * 0.5);
    const pylonMat = makeMetallic(0x475569, 0.35, 0.72);
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.9, 8), pylonMat);
      pylon.position.set(side * halfW, 0.1, 0);
      group.add(pylon);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), makeGlow(0xf43f5e, 2.2));
      cap.position.set(side * halfW, 0.52, 0);
      group.add(cap);
    }
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, halfW * 2, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
    );
    beamMesh.rotation.z = Math.PI / 2;
    beamMesh.position.y = 0.28;
    group.add(beamMesh);
    return { group, beamMesh };
  }

  if (kind === 'plasmaVent') {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 0.65, 8), makeMetallic(0x7c2d12, 0.4, 0.6));
    group.add(nozzle);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), makeGlow(0xf97316, 2.2));
    core.position.y = 0.34;
    group.add(core);

    const telegraphMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.45, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    telegraphMesh.rotation.x = -Math.PI / 2;
    telegraphMesh.position.y = 0.1;
    group.add(telegraphMesh);

    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.85, 8.5, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    beamMesh.rotation.x = Math.PI / 2;
    beamMesh.position.set(0, 0.2, 4.4);
    beamMesh.visible = false;
    group.add(beamMesh);
    return { group, beamMesh, telegraphMesh };
  }

  if (kind === 'cryoShard') {
    const spinPart = new THREE.Group();
    const iceMat = makeMetallic(0x38bdf8, 0.15, 0.3, 0x0284c7, 0.45);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), iceMat);
    crystal.scale.set(0.9, 1.2, 0.9);
    spinPart.add(crystal);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.08, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = Math.PI / 2;
    spinPart.add(ring);
    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'fuelSilo') {
    const spinPart = new THREE.Group();
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.72, 1.35, 12),
      makeMetallic(0xdc2626, 0.34, 0.58, 0x7f1d1d, 0.35)
    );
    tank.position.y = 0.2;
    spinPart.add(tank);

    const bandMat = makeGlow(0xfacc15, 1.35);
    for (const yOff of [-0.18, 0.52]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.08, 6, 16), bandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = yOff;
      spinPart.add(band);
    }

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.68, 0.22, 12),
      makeMetallic(0x334155, 0.4, 0.75)
    );
    cap.position.y = 0.96;
    spinPart.add(cap);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), makeGlow(0xf97316, 2.4));
    beacon.position.y = 1.12;
    spinPart.add(beacon);

    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.18, 20),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.48, side: THREE.DoubleSide })
    );
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.y = -0.35;
    group.add(dangerRing);

    group.add(spinPart);
    return { group, spinPart };
  }

  if (kind === 'supplyCrate') {
    const spinPart = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.96, 1.18),
      makeMetallic(0x475569, 0.36, 0.72)
    );
    box.position.y = 0.14;
    spinPart.add(box);

    const goldTrimMat = makeMetallic(0xfacc15, 0.24, 0.85, 0xb45309, 0.4);
    const frameX = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.2, 1.26), goldTrimMat);
    frameX.position.y = 0.14;
    spinPart.add(frameX);
    const frameZ = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.04, 1.24), goldTrimMat);
    frameZ.position.y = 0.14;
    spinPart.add(frameZ);
    const frameW = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.04, 0.22), goldTrimMat);
    frameW.position.y = 0.14;
    spinPart.add(frameW);

    const topEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), makeGlow(0xfef08a, 2.2));
    topEmblem.position.y = 0.82;
    spinPart.add(topEmblem);

    group.add(spinPart);
    return { group, spinPart };
  }

  // voidPortal
  const spinPart = new THREE.Group();
  const blackCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x090516 })
  );
  spinPart.add(blackCore);
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.28, 0.14, 8, 22),
    makeGlow(0xa855f7, 2.3)
  );
  outerRing.rotation.x = Math.PI / 2;
  spinPart.add(outerRing);
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.08, 8, 18),
    makeGlow(0xe879f9, 2.0)
  );
  innerRing.rotation.x = Math.PI / 2;
  spinPart.add(innerRing);
  group.add(spinPart);
  return { group, spinPart };
}

export interface DeckModelHandle {
  group: THREE.Group;
  hullMats: THREE.MeshStandardMaterial[];
  thrusters: THREE.Mesh[];
}

export function createDeckModel(variant: DeckVariant, width: number, length: number): DeckModelHandle {
  const group = new THREE.Group();
  const hullMats: THREE.MeshStandardMaterial[] = [];
  const thrusters: THREE.Mesh[] = [];

  const mainColor = variant === 'carrier' ? 0x1e293b : variant === 'barge' ? 0x3b2f24 : 0x1f1933;
  const trimColor = variant === 'carrier' ? 0x334155 : variant === 'barge' ? 0x57402d : 0x3b2d5c;
  const stripeColor = variant === 'carrier' ? 0xfacc15 : variant === 'barge' ? 0xf97316 : 0x38bdf8;
  const glowColor = variant === 'carrier' ? 0x38bdf8 : variant === 'barge' ? 0xf97316 : 0xc084fc;

  const deckMat = makeMetallic(mainColor, 0.56, 0.62);
  const trimMat = makeMetallic(trimColor, 0.48, 0.68);
  const darkMat = makeMetallic(0x0f172a, 0.62, 0.55);
  const stripeMat = makeGlow(stripeColor, variant === 'carrier' ? 0.55 : 0.95);
  hullMats.push(deckMat, trimMat, darkMat);

  // Main armored flight deck slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.62, length), deckMat);
  slab.position.set(0, -0.05, 0);
  group.add(slab);

  // Lower keel volume for strong 3D depth underneath flight plane
  const keel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.95, length * 0.92), darkMat);
  keel.position.set(0, -0.82, 0);
  group.add(keel);

  // Beveled front prow
  const prow = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.42, 2.3, 4),
    trimMat
  );
  prow.rotation.x = Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.scale.set(1.18, 1.0, 0.28);
  prow.position.set(0, -0.1, length * 0.5 + 0.8);
  group.add(prow);

  // Armored side rails & recessed gun bays
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, length * 0.94), trimMat);
    rail.position.set(side * (width * 0.5 + 0.08), 0.04, 0);
    group.add(rail);

    const bayCount = variant === 'citadel' ? 4 : 3;
    for (let i = 0; i < bayCount; i++) {
      const bz = -length * 0.34 + (i / Math.max(1, bayCount - 1)) * length * 0.68;
      const wingSponson = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 1.45), trimMat);
      wingSponson.position.set(side * (width * 0.5 + 0.32), -0.1, bz);
      group.add(wingSponson);

      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.6), stripeMat);
      beacon.position.set(side * (width * 0.5 + 0.16), 0.46, bz);
      group.add(beacon);
    }
  }

  // Variant-specific top deck markings / reactor conduits
  if (variant === 'carrier') {
    for (let z = -length * 0.4; z <= length * 0.4; z += 1.65) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.85), stripeMat);
      dash.position.set(0, 0.29, z);
      group.add(dash);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 2.3), trimMat);
    bridge.position.set(width * 0.5 - 0.55, 0.52, -length * 0.12);
    group.add(bridge);
  } else if (variant === 'barge') {
    for (const sx of [-width * 0.18, width * 0.18]) {
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, length * 0.86), stripeMat);
      conduit.position.set(sx, 0.28, 0);
      group.add(conduit);
    }
    for (let z = -length * 0.36; z <= length * 0.36; z += 2.6) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.18, 0.35), darkMat);
      girder.position.set(0, 0.32, z);
      group.add(girder);
    }
  } else {
    // Citadel obsidian-violet energy ribs
    for (let z = -length * 0.38; z <= length * 0.38; z += 2.1) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.12, 0.22), stripeMat);
      rib.position.set(0, 0.3, z);
      group.add(rib);
    }
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, length * 0.88), makeGlow(0xe879f9, 1.05));
    spine.position.set(0, 0.29, 0);
    group.add(spine);
  }

  // Rear thruster exhaust cones
  const thrusterOffsets =
    variant === 'carrier'
      ? [-width * 0.28, 0, width * 0.28]
      : variant === 'barge'
        ? [-width * 0.24, width * 0.24]
        : [-width * 0.34, -width * 0.12, width * 0.12, width * 0.34];
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.78,
  });
  for (const tx of thrusterOffsets) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.85, 8), darkMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(tx, -0.1, -length * 0.5 - 0.3);
    group.add(nozzle);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.3, 8), thrusterMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(tx, -0.1, -length * 0.5 - 1.55);
    group.add(flame);
    thrusters.push(flame);
  }

  return { group, hullMats, thrusters };
}

export function createDeckCraterMesh(): THREE.Group {
  const g = new THREE.Group();
  const scorch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.84, 0.12, 10),
    new THREE.MeshBasicMaterial({ color: 0x090b12 })
  );
  g.add(scorch);
  const ember = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 0.16, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
  );
  ember.position.y = 0.04;
  g.add(ember);
  return g;
}



