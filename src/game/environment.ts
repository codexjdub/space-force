import * as THREE from 'three';
import type { StageTheme } from '../types';

export type { StageTheme };

interface ScrollProp {
  mesh: THREE.Object3D;
  speedMult: number;
  rotSpeed?: THREE.Vector3;
  wrapZ: number;
  resetZ: number;
}

export class SpaceEnvironment {
  public readonly group = new THREE.Group();
  private readonly propsGroup = new THREE.Group();
  private starfieldA: THREE.Points | null = null;
  private starfieldB: THREE.Points | null = null;
  private nebulaPlane: THREE.Mesh | null = null;
  private planetMesh: THREE.Mesh | null = null;
  private scrollProps: ScrollProp[] = [];
  private currentTheme: StageTheme = 'shipyard';
  private elapsed = 0;

  constructor() {
    this.group.add(this.propsGroup);
    this.buildStarfields();
    this.setTheme('shipyard');
  }

  private buildStarfields(): void {
    const createPoints = (count: number, yMin: number, yMax: number, size: number, opacity: number) => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color(0xffffff),
        new THREE.Color(0xbae6fd),
        new THREE.Color(0xfef08a),
        new THREE.Color(0x93c5fd),
      ];
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 84;
        positions[i * 3 + 1] = yMin + Math.random() * (yMax - yMin);
        positions[i * 3 + 2] = (Math.random() - 0.5) * 110;
        const c = palette[Math.floor(Math.random() * palette.length)];
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size,
        vertexColors: true,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      return new THREE.Points(geo, mat);
    };

    this.starfieldA = createPoints(520, -24, -14, 0.24, 0.85);
    this.starfieldB = createPoints(260, -13, -7, 0.34, 0.92);
    this.group.add(this.starfieldA, this.starfieldB);
  }

  private makeNebulaTexture(theme: StageTheme): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle =
      theme === 'shipyard'
        ? '#040916'
        : theme === 'asteroids'
          ? '#0e0804'
          : theme === 'solar'
            ? '#150602'
            : theme === 'cryo'
              ? '#040e1a'
              : theme === 'singularity'
                ? '#090418'
                : '#0b0509';
    ctx.fillRect(0, 0, 512, 512);

    const blobs =
      theme === 'shipyard'
        ? [
            { x: 150, y: 180, r: 220, c: 'rgba(14, 116, 184, 0.36)' },
            { x: 370, y: 310, r: 240, c: 'rgba(30, 64, 175, 0.28)' },
            { x: 260, y: 400, r: 180, c: 'rgba(56, 189, 248, 0.18)' },
          ]
        : theme === 'asteroids'
          ? [
              { x: 160, y: 200, r: 240, c: 'rgba(180, 83, 9, 0.34)' },
              { x: 350, y: 320, r: 210, c: 'rgba(124, 45, 18, 0.35)' },
              { x: 250, y: 120, r: 170, c: 'rgba(245, 158, 11, 0.18)' },
            ]
          : theme === 'solar'
            ? [
                { x: 256, y: 160, r: 260, c: 'rgba(234, 88, 12, 0.44)' },
                { x: 140, y: 340, r: 210, c: 'rgba(217, 119, 6, 0.34)' },
                { x: 380, y: 260, r: 180, c: 'rgba(250, 204, 21, 0.22)' },
              ]
            : theme === 'cryo'
              ? [
                  { x: 180, y: 200, r: 240, c: 'rgba(14, 165, 233, 0.36)' },
                  { x: 350, y: 320, r: 220, c: 'rgba(6, 182, 212, 0.28)' },
                  { x: 260, y: 140, r: 170, c: 'rgba(186, 230, 253, 0.2)' },
                ]
              : theme === 'singularity'
                ? [
                    { x: 256, y: 240, r: 250, c: 'rgba(124, 58, 237, 0.42)' },
                    { x: 150, y: 350, r: 200, c: 'rgba(192, 132, 252, 0.24)' },
                    { x: 370, y: 160, r: 175, c: 'rgba(234, 179, 8, 0.16)' },
                  ]
                : [
                    { x: 170, y: 220, r: 230, c: 'rgba(153, 27, 27, 0.36)' },
                    { x: 360, y: 300, r: 220, c: 'rgba(69, 10, 10, 0.42)' },
                    { x: 260, y: 140, r: 180, c: 'rgba(225, 29, 72, 0.18)' },
                  ];

    for (const b of blobs) {
      const grad = ctx.createRadialGradient(b.x, b.y, 12, b.x, b.y, b.r);
      grad.addColorStop(0, b.c);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setTheme(theme: StageTheme): void {
    this.currentTheme = theme;
    // Clear previous props
    while (this.propsGroup.children.length > 0) {
      this.propsGroup.remove(this.propsGroup.children[0]);
    }
    this.scrollProps = [];

    if (this.nebulaPlane) {
      this.group.remove(this.nebulaPlane);
      this.nebulaPlane = null;
    }
    if (this.planetMesh) {
      this.group.remove(this.planetMesh);
      this.planetMesh = null;
    }

    // Deep space nebula backdrop plane
    const nebMat = new THREE.MeshBasicMaterial({
      map: this.makeNebulaTexture(theme),
      depthWrite: false,
    });
    this.nebulaPlane = new THREE.Mesh(new THREE.PlaneGeometry(130, 140), nebMat);
    this.nebulaPlane.rotation.x = -Math.PI / 2;
    this.nebulaPlane.position.set(0, -26, -8);
    this.group.add(this.nebulaPlane);

    if (theme === 'shipyard') {
      this.buildShipyardProps();
    } else if (theme === 'asteroids') {
      this.buildAsteroidProps();
    } else if (theme === 'solar') {
      this.buildSolarProps();
    } else if (theme === 'cryo') {
      this.buildCryoProps();
    } else if (theme === 'singularity') {
      this.buildSingularityProps();
    } else {
      this.buildDreadnoughtProps();
    }
  }

  private makeEarthTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Deep ocean gradient
    const ocean = ctx.createLinearGradient(0, 0, 0, 256);
    ocean.addColorStop(0, '#0c4a6e');
    ocean.addColorStop(0.5, '#0369a1');
    ocean.addColorStop(1, '#082f49');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, 512, 256);

    // Stylized landmass patches
    ctx.fillStyle = 'rgba(22, 101, 52, 0.72)';
    const patches = [
      [85, 90, 62, 34, 0.2],
      [140, 120, 48, 28, -0.3],
      [250, 75, 78, 38, 0.15],
      [310, 130, 56, 40, -0.2],
      [420, 95, 65, 32, 0.25],
      [190, 175, 52, 26, 0.1],
      [380, 170, 60, 28, -0.15],
    ];
    for (const [x, y, rx, ry, rot] of patches) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swirling white atmospheric clouds
    ctx.fillStyle = 'rgba(224, 242, 254, 0.34)';
    for (let i = 0; i < 28; i++) {
      const cx = (i * 53 + 24) % 512;
      const cy = 28 + ((i * 37) % 200);
      const rw = 28 + (i % 5) * 16;
      const rh = 7 + (i % 3) * 5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, (i % 4 - 2) * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildShipyardProps(): void {
    // Distant Earth curvature glowing far below with continents & cloud cover
    const earthTex = this.makeEarthTexture();
    const planetMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      emissive: 0x075985,
      emissiveIntensity: 0.28,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(28, 40, 30), planetMat);
    this.planetMesh.position.set(-4, -46, 12);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(28.9, 32, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.planetMesh.add(atmosphere);
    this.group.add(this.planetMesh);

    // Modular orbital drydock gantries scrolling beneath the combat plane
    const steel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.78 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
    const beaconCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const beaconAmber = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const gantry = new THREE.Group();

      const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 14), steel);
      gantry.add(deck);

      const runway = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 13.2), deckMat);
      runway.position.y = 0.6;
      gantry.add(runway);

      // Crane trusses & glowing landing beacons
      for (let z = -5; z <= 5; z += 5) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 0.55), steel);
        pillar.position.set(side * -2.6, 1.4, z);
        gantry.add(pillar);

        const light = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 0.16, 0.8),
          z === 0 ? beaconAmber : beaconCyan
        );
        light.position.set(side * 2.2, 0.72, z);
        gantry.add(light);
      }

      const arm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 0.65), steel);
      arm.position.set(side * -0.4, 2.4, 0);
      gantry.add(arm);

      gantry.position.set(side * (9.4 + (i % 3) * 1.4), -7.2 - (i % 2) * 1.4, -52 + i * 18);
      this.propsGroup.add(gantry);
      this.scrollProps.push({
        mesh: gantry,
        speedMult: 1.0,
        wrapZ: 42,
        resetZ: -64,
      });
    }

    // Floating background space rocks
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.15 });
    for (let i = 0; i < 10; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + (i % 3) * 0.55, 0), rockMat);
      rock.position.set((Math.random() - 0.5) * 32, -10 - Math.random() * 6, -50 + i * 10);
      this.propsGroup.add(rock);
      this.scrollProps.push({
        mesh: rock,
        speedMult: 0.72,
        rotSpeed: new THREE.Vector3(0.25, 0.35, 0.15),
        wrapZ: 36,
        resetZ: -56,
      });
    }
  }

  private buildAsteroidProps(): void {
    const rockMatA = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92, metalness: 0.18 });
    const rockMatB = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.25 });
    const rigMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.78 });
    const oreGlow = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // Rich deep-field tumbling asteroids
    for (let i = 0; i < 24; i++) {
      const scale = 1.0 + (i % 4) * 0.75;
      const geo = new THREE.DodecahedronGeometry(scale, 0);
      const rock = new THREE.Mesh(geo, i % 3 === 0 ? rockMatB : rockMatA);
      rock.scale.set(1.0 + (i % 3) * 0.2, 0.75, 1.1);
      rock.position.set(
        (Math.random() - 0.5) * 36,
        -6.2 - (i % 5) * 2.1,
        -60 + i * 4.4
      );
      this.propsGroup.add(rock);
      this.scrollProps.push({
        mesh: rock,
        speedMult: 0.65 + (i % 3) * 0.25,
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 0.4
        ),
        wrapZ: 38,
        resetZ: -64,
      });
    }

    // Mining beacon rigs on flanks
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rig = new THREE.Group();
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 6, 6), rigMat);
      rig.add(tower);
      const solar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 1.6), rigMat);
      solar.position.y = 1.6;
      rig.add(solar);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), oreGlow);
      beacon.position.y = 3.2;
      rig.add(beacon);

      rig.position.set(side * 12.2, -7.8, -50 + i * 26);
      this.propsGroup.add(rig);
      this.scrollProps.push({
        mesh: rig,
        speedMult: 1.05,
        wrapZ: 42,
        resetZ: -62,
      });
    }
  }

  private buildDreadnoughtProps(): void {
    // Colossal scrolling dreadnought super-hull directly underneath!
    const hullDark = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.52, metalness: 0.82 });
    const armorPlate = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.44, metalness: 0.76 });
    const trimRed = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const ventAmber = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();

      // Wide dreadnought armor deck
      const base = new THREE.Mesh(new THREE.BoxGeometry(24, 1.2, 16), hullDark);
      seg.add(base);

      // Left and right raised trench walls
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 15.2), armorPlate);
        wall.position.set(side * 9.5, 1.4, 0);
        seg.add(wall);

        const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 14.4), trimRed);
        conduit.position.set(side * 6.5, 1.8, 0);
        seg.add(conduit);
      }

      // Glowing reactor vent grates down the center trench
      for (const z of [-4.5, 4.5]) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 2.2), ventAmber);
        vent.position.set(0, 0.65, z);
        seg.add(vent);
      }

      seg.position.set(0, -7.8, -54 + i * 16.5);
      this.propsGroup.add(seg);
      this.scrollProps.push({
        mesh: seg,
        speedMult: 1.25,
        wrapZ: 44,
        resetZ: -55,
      });
    }
  }

  private buildSolarProps(): void {
    // Blazing Helios sun curvature below & golden plasma collector towers
    const sunMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.25,
      roughness: 0.4,
      metalness: 0.1,
    });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(26, 36, 26), sunMat);
    this.planetMesh.position.set(2, -45, -10);
    this.group.add(this.planetMesh);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3f2e22, roughness: 0.48, metalness: 0.72 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tower = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 12), frameMat);
      tower.add(base);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 11.4), glowMat);
      rail.position.set(side * -2.2, 0.85, 0);
      tower.add(rail);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.18, 8, 16), glowMat);
      ring.position.set(0, 2.2, 0);
      tower.add(ring);

      tower.position.set(side * 10.6, -7.2, -52 + i * 18);
      this.propsGroup.add(tower);
      this.scrollProps.push({
        mesh: tower,
        speedMult: 1.05,
        wrapZ: 42,
        resetZ: -64,
      });
    }
  }

  private buildCryoProps(): void {
    // Frozen drifting glacier crystals & cryo-locked hull fragments
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0369a1,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.35,
    });
    const darkIce = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.45,
      metalness: 0.55,
    });

    for (let i = 0; i < 16; i++) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1 + (i % 4) * 0.7, 0),
        i % 2 === 0 ? iceMat : darkIce
      );
      shard.scale.set(0.8, 1.7, 0.8);
      const side = i % 2 === 0 ? -1 : 1;
      shard.position.set(
        side * (6.2 + (i % 5) * 2.8) + (Math.random() - 0.5) * 3,
        -6.5 - (i % 4) * 2.2,
        -56 + i * 7.2
      );
      this.propsGroup.add(shard);
      this.scrollProps.push({
        mesh: shard,
        speedMult: 0.9 + (i % 3) * 0.2,
        rotSpeed: new THREE.Vector3(0.35, 0.55, 0.25),
        wrapZ: 42,
        resetZ: -62,
      });
    }
  }

  private buildSingularityProps(): void {
    // Massive dark event horizon sphere with glowing gold & violet accretion rings
    const bhMat = new THREE.MeshBasicMaterial({ color: 0x05020a });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 24), bhMat);
    this.planetMesh.position.set(0, -34, -12);

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(20, 0.95, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.65 })
    );
    ringA.rotation.x = Math.PI * 0.44;
    this.planetMesh.add(ringA);

    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(24.5, 0.45, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55 })
    );
    ringB.rotation.x = Math.PI * 0.48;
    this.planetMesh.add(ringB);
    this.group.add(this.planetMesh);

    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x312e81,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.72,
    });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const gate = new THREE.Group();
      const pillar = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), pylonMat);
      pillar.scale.set(1, 2.2, 1);
      gate.add(pillar);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 6, 18), goldMat);
      halo.rotation.x = Math.PI / 2;
      gate.add(halo);

      gate.position.set(side * 11.2, -6.5, -54 + i * 14);
      this.propsGroup.add(gate);
      this.scrollProps.push({
        mesh: gate,
        speedMult: 1.15,
        rotSpeed: new THREE.Vector3(0, 0.7 * side, 0),
        wrapZ: 42,
        resetZ: -64,
      });
    }
  }

  public update(dt: number, scrollSpeed: number): void {
    this.elapsed += dt;

    // Scroll parallax starfields
    const scrollPoints = (pts: THREE.Points | null, speed: number) => {
      if (!pts) return;
      const pos = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let z = pos.getZ(i) + dt * speed;
        if (z > 48) z -= 108;
        pos.setZ(i, z);
      }
      pos.needsUpdate = true;
    };

    scrollPoints(this.starfieldA, scrollSpeed * 0.45);
    scrollPoints(this.starfieldB, scrollSpeed * 1.15);

    if (this.planetMesh) {
      this.planetMesh.rotation.y += dt * 0.012;
    }

    for (const p of this.scrollProps) {
      p.mesh.position.z += dt * scrollSpeed * p.speedMult;
      if (p.mesh.position.z > p.wrapZ) {
        p.mesh.position.z = p.resetZ;
      }
      if (p.rotSpeed) {
        p.mesh.rotation.x += dt * p.rotSpeed.x;
        p.mesh.rotation.y += dt * p.rotSpeed.y;
        p.mesh.rotation.z += dt * p.rotSpeed.z;
      }
    }

    if (this.nebulaPlane) {
      this.nebulaPlane.rotation.z = Math.sin(this.elapsed * 0.06) * 0.05;
    }
  }

  public getTheme(): StageTheme {
    return this.currentTheme;
  }
}
