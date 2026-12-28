import * as THREE from 'three';
import type { TrackSide } from '@magic-athlete-pokemon/shared';

export interface IslandLandmarkRig {
  group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
}

function buildPalmTree(scale = 1): { group: THREE.Group; canopy: THREE.Group } {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#16A34A',
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  // Slightly curved segmented trunk
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085 - i * 0.012, 0.1 - i * 0.012, 0.38, 8),
      trunkMat
    );
    seg.position.set(i * 0.045, 0.18 + i * 0.34, 0);
    seg.rotation.z = -0.11 * i;
    seg.castShadow = true;
    group.add(seg);
  }

  const canopy = new THREE.Group();
  canopy.position.set(0.16, 1.48, 0);
  const frondGeo = new THREE.ConeGeometry(0.18, 0.85, 5);
  frondGeo.scale(1, 1, 0.25);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.set(Math.cos(a) * 0.36, -0.05, Math.sin(a) * 0.36);
    frond.rotation.y = -a + Math.PI / 2;
    frond.rotation.x = 1.15;
    frond.castShadow = true;
    canopy.add(frond);
  }

  // Tiny coconuts
  const cocoMat = new THREE.MeshStandardMaterial({ color: '#451A03', roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), cocoMat);
    coco.position.set(Math.cos(a) * 0.09, -0.08, Math.sin(a) * 0.09);
    canopy.add(coco);
  }

  group.add(canopy);
  group.scale.setScalar(scale);
  return { group, canopy };
}

export function buildIslandLandmarks(trackSide: TrackSide, boardTopY: number, boardCenterZ: number): IslandLandmarkRig {
  const group = new THREE.Group();
  group.position.set(0, boardTopY, boardCenterZ);

  if (trackSide === 'melemele') {
    // 3D Tropical Palm Trees + Golden Sand Mound
    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.9 })
    );
    sand.position.set(-2.35, 0.06, -1.45);
    sand.receiveShadow = true;
    group.add(sand);

    const p1 = buildPalmTree(0.95);
    p1.group.position.set(-2.45, 0.08, -1.55);
    group.add(p1.group);

    const p2 = buildPalmTree(0.75);
    p2.group.position.set(-1.95, 0.08, -1.25);
    p2.group.rotation.y = 1.8;
    group.add(p2.group);

    const p3 = buildPalmTree(0.82);
    p3.group.position.set(2.35, 0.02, 1.55);
    p3.group.rotation.y = -0.9;
    group.add(p3.group);

    return {
      group,
      update: (elapsed) => {
        p1.canopy.rotation.z = Math.sin(elapsed * 1.8) * 0.08;
        p2.canopy.rotation.z = Math.sin(elapsed * 2.1 + 1.2) * 0.09;
        p3.canopy.rotation.z = Math.sin(elapsed * 1.6 + 2.4) * 0.07;
      },
    };
  }

  if (trackSide === 'akala') {
    // 3D Wela Volcano with glowing lava caldera + rising smoke puffs
    const volcano = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 1.45, 16, 1, false),
      new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.9 })
    );
    volcano.position.set(2.05, 0.72, -1.45);
    volcano.castShadow = true;
    volcano.receiveShadow = true;
    group.add(volcano);

    const lava = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.14, 14),
      new THREE.MeshStandardMaterial({
        color: '#F97316',
        emissive: '#EA580C',
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    );
    lava.position.set(2.05, 1.38, -1.45);
    group.add(lava);

    const smokePuffs: THREE.Mesh[] = [];
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      transparent: true,
      opacity: 0.55,
      roughness: 1,
    });
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18 + i * 0.04, 10, 10), smokeMat);
      puff.position.set(2.05, 1.55 + i * 0.35, -1.45);
      group.add(puff);
      smokePuffs.push(puff);
    }

    // Lush palm by Akala waterfall
    const palm = buildPalmTree(0.72);
    palm.group.position.set(-2.2, 0.02, 1.6);
    group.add(palm.group);

    return {
      group,
      update: (elapsed) => {
        smokePuffs.forEach((puff, i) => {
          const cycle = (elapsed * 0.45 + i * 0.25) % 1;
          puff.position.y = 1.48 + cycle * 1.35;
          puff.position.x = 2.05 + Math.sin(elapsed * 1.5 + i) * 0.15;
          const s = 0.65 + cycle * 0.9;
          puff.scale.setScalar(s);
        });
        palm.canopy.rotation.z = Math.sin(elapsed * 2.0) * 0.07;
      },
    };
  }

  if (trackSide === 'ula_ula') {
    // 3D Snow-Capped Mount Lanakila + Hokulani Observatory with spinning radar dish
    const mtnBase = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 1.7, 7),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85, flatShading: true })
    );
    mtnBase.position.set(-1.95, 0.85, -1.35);
    mtnBase.castShadow = true;
    group.add(mtnBase);

    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.68, 7),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.4, flatShading: true })
    );
    snowCap.position.set(-1.95, 1.42, -1.35);
    snowCap.castShadow = true;
    group.add(snowCap);

    // Hokulani Observatory dome
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.48, 0.32, 16),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.5 })
    );
    domeBase.position.set(2.25, 0.16, 1.35);
    domeBase.castShadow = true;
    group.add(domeBase);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', metalness: 0.35, roughness: 0.25 })
    );
    dome.position.set(2.25, 0.32, 1.35);
    dome.castShadow = true;
    group.add(dome);

    const radarPivot = new THREE.Group();
    radarPivot.position.set(2.25, 0.82, 1.35);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.14, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', side: THREE.DoubleSide })
    );
    dish.rotation.x = Math.PI / 3;
    radarPivot.add(dish);
    group.add(radarPivot);

    return {
      group,
      update: (elapsed) => {
        radarPivot.rotation.y = elapsed * 1.4;
      },
    };
  }

  // Poni Pass — Ancient Poni Altar Stone Arch + Levitating Mystical Z-Crystals
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#6B21A8',
    roughness: 0.8,
    flatShading: true,
  });
  const pillarGeo = new THREE.BoxGeometry(0.32, 1.45, 0.32);
  const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
  leftPillar.position.set(1.85, 0.72, -1.45);
  leftPillar.castShadow = true;
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
  rightPillar.position.set(2.75, 0.72, -1.45);
  rightPillar.castShadow = true;
  group.add(rightPillar);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.26, 0.42), stoneMat);
  lintel.position.set(2.3, 1.52, -1.45);
  lintel.castShadow = true;
  group.add(lintel);

  const altarCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#9333EA',
      emissiveIntensity: 0.85,
      metalness: 0.4,
      roughness: 0.15,
    })
  );
  altarCrystal.position.set(2.3, 0.85, -1.45);
  altarCrystal.castShadow = true;
  group.add(altarCrystal);

  return {
    group,
    update: (elapsed) => {
      altarCrystal.position.y = 0.88 + Math.sin(elapsed * 2.6) * 0.14;
      altarCrystal.rotation.y = elapsed * 1.8;
    },
  };
}
