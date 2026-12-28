import * as THREE from 'three';
import type { TrackSide } from '@magic-athlete-pokemon/shared';

export interface IslandLandmarkRig {
  group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
}

/**
 * Stylized low-poly tropical coconut palm tree using a smooth curved trunk,
 * arched leaf fronds (curved ribbons), and a tight cluster of brown coconuts.
 * Placed cleanly OUTSIDE the board perimeter so it never covers any track tiles.
 */
function buildPalmTree(scale = 1): { group: THREE.Group; canopy: THREE.Group } {
  const group = new THREE.Group();

  // Smooth curved trunk via CatmullRomCurve3 + TubeGeometry
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.55, 0.02),
    new THREE.Vector3(0.22, 1.15, 0.04),
    new THREE.Vector3(0.32, 1.72, 0.02),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.11, 8, false);
  // Gently taper trunk radius toward the crown
  const posAttr = trunkGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = Math.max(0, Math.min(1, y / 1.72));
    const pt = curve.getPoint(t);
    const shrink = 1.0 - t * 0.42;
    posAttr.setX(i, pt.x + (posAttr.getX(i) - pt.x) * shrink);
    posAttr.setZ(i, pt.z + (posAttr.getZ(i) - pt.z) * shrink);
  }
  trunkGeo.computeVertexNormals();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#A16207',
    roughness: 0.88,
    metalness: 0.0,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Subtle bark rings for crisp tactile look
  const ringMat = new THREE.MeshStandardMaterial({ color: '#713F12', roughness: 0.92 });
  for (let r = 1; r <= 5; r++) {
    const t = r / 6;
    const pt = curve.getPoint(t);
    const rad = 0.115 * (1 - t * 0.38);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 6, 12), ringMat);
    ring.position.copy(pt);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.y = 0.15;
    group.add(ring);
  }

  // Crown canopy group (gently sways in the breeze)
  const canopy = new THREE.Group();
  canopy.position.copy(curve.getPoint(1));

  // Build arched curved palm frond geometry
  const makeFrondGeo = (len: number, width: number, droop: number) => {
    const geo = new THREE.PlaneGeometry(width, len, 2, 7);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i) + len / 2; // shift base to 0
      const u = py / len; // 0 at stem -> 1 at tip
      const widthScale = Math.sin(u * Math.PI) * (1 - u * 0.25);
      const archY = Math.sin(u * Math.PI * 0.72) * 0.36 - u * u * droop;
      const vFold = Math.abs(px) * -0.18; // subtle V crease
      p.setXYZ(i, px * widthScale, archY + vFold, py);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const leafMatMain = new THREE.MeshStandardMaterial({
    color: '#16A34A',
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const leafMatBright = new THREE.MeshStandardMaterial({
    color: '#22C55E',
    roughness: 0.55,
    side: THREE.DoubleSide,
  });

  const outerFrondGeo = makeFrondGeo(1.18, 0.38, 0.55);
  const innerFrondGeo = makeFrondGeo(0.88, 0.30, 0.28);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(outerFrondGeo, i % 2 === 0 ? leafMatMain : leafMatBright);
    frond.rotation.y = a;
    frond.castShadow = true;
    frond.receiveShadow = true;
    canopy.add(frond);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const frond = new THREE.Mesh(innerFrondGeo, leafMatBright);
    frond.rotation.y = a;
    frond.rotation.x = -0.18;
    frond.castShadow = true;
    canopy.add(frond);
  }

  // Tidy cluster of 3 glossy brown coconuts tucked underneath the fronds
  const cocoMat = new THREE.MeshStandardMaterial({
    color: '#5C3317',
    roughness: 0.62,
    metalness: 0.05,
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), cocoMat);
    coco.position.set(Math.cos(a) * 0.11, -0.07, Math.sin(a) * 0.11);
    coco.castShadow = true;
    canopy.add(coco);
  }

  group.add(canopy);
  group.scale.setScalar(scale);
  return { group, canopy };
}

/**
 * All 3D landmarks sit cleanly on the GRASS tabletop flanking the board perimeter
 * (|x| > 6.3 or outside ±4.6 z from board center) so 100% of every Alola Island
 * board's tiles, numbers, icons, and center title banner remain unobstructed.
 */
export function buildIslandLandmarks(
  trackSide: TrackSide,
  _boardTopY: number,
  boardCenterZ: number
): IslandLandmarkRig {
  const group = new THREE.Group();
  group.position.set(0, 0, boardCenterZ);

  if (trackSide === 'melemele') {
    // Two breezy tropical coconut palms flanking the front-left and back-right corners of the board
    const p1 = buildPalmTree(1.22);
    p1.group.position.set(-6.55, 0, 3.65);
    p1.group.rotation.y = 0.5;
    group.add(p1.group);

    const p2 = buildPalmTree(0.95);
    p2.group.position.set(-7.35, 0, 2.75);
    p2.group.rotation.y = 2.1;
    group.add(p2.group);

    const p3 = buildPalmTree(1.1);
    p3.group.position.set(6.85, 0, -2.55);
    p3.group.rotation.y = -1.6;
    group.add(p3.group);

    return {
      group,
      update: (elapsed) => {
        p1.canopy.rotation.z = Math.sin(elapsed * 1.6) * 0.06;
        p2.canopy.rotation.z = Math.sin(elapsed * 1.9 + 1.1) * 0.07;
        p3.canopy.rotation.z = Math.sin(elapsed * 1.5 + 2.3) * 0.06;
      },
    };
  }

  if (trackSide === 'akala') {
    // Wela Volcano flanking back-right corner on the grass (zero overlap with board tiles)
    const volcano = new THREE.Mesh(
      new THREE.ConeGeometry(1.35, 2.0, 14, 1, false),
      new THREE.MeshStandardMaterial({ color: '#57534E', roughness: 0.9, flatShading: true })
    );
    volcano.position.set(7.2, 1.0, -2.8);
    volcano.castShadow = true;
    volcano.receiveShadow = true;
    group.add(volcano);

    const lava = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.42, 0.16, 14),
      new THREE.MeshStandardMaterial({
        color: '#F97316',
        emissive: '#EA580C',
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    );
    lava.position.set(7.2, 1.94, -2.8);
    group.add(lava);

    const smokePuffs: THREE.Mesh[] = [];
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      transparent: true,
      opacity: 0.55,
      roughness: 1,
    });
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22 + i * 0.05, 10, 10), smokeMat);
      puff.position.set(7.2, 2.15 + i * 0.38, -2.8);
      group.add(puff);
      smokePuffs.push(puff);
    }

    const palm = buildPalmTree(1.0);
    palm.group.position.set(-6.7, 0, 3.6);
    palm.group.rotation.y = 0.8;
    group.add(palm.group);

    return {
      group,
      update: (elapsed) => {
        smokePuffs.forEach((puff, i) => {
          const cycle = (elapsed * 0.42 + i * 0.25) % 1;
          puff.position.y = 2.08 + cycle * 1.45;
          puff.position.x = 7.2 + Math.sin(elapsed * 1.4 + i) * 0.18;
          puff.scale.setScalar(0.65 + cycle * 0.9);
        });
        palm.canopy.rotation.z = Math.sin(elapsed * 1.8) * 0.06;
      },
    };
  }

  if (trackSide === 'ula_ula') {
    // Snow-Capped Mount Lanakila flanking back-left corner on the grass
    const mtnBase = new THREE.Mesh(
      new THREE.ConeGeometry(1.4, 2.2, 7),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85, flatShading: true })
    );
    mtnBase.position.set(-7.1, 1.1, -2.6);
    mtnBase.castShadow = true;
    group.add(mtnBase);

    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.58, 0.82, 7),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.4, flatShading: true })
    );
    snowCap.position.set(-7.1, 1.85, -2.6);
    snowCap.castShadow = true;
    group.add(snowCap);

    // Hokulani Observatory dome flanking back-right corner
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.62, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.5 })
    );
    domeBase.position.set(7.1, 0.21, -2.6);
    domeBase.castShadow = true;
    group.add(domeBase);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', metalness: 0.35, roughness: 0.25 })
    );
    dome.position.set(7.1, 0.42, -2.6);
    dome.castShadow = true;
    group.add(dome);

    const radarPivot = new THREE.Group();
    radarPivot.position.set(7.1, 1.05, -2.6);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.16, 12, 1, true),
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

  // Poni Pass — Ancient Poni Altar Stone Arch flanking back-right corner on the grass
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#6B21A8',
    roughness: 0.8,
    flatShading: true,
  });
  const pillarGeo = new THREE.BoxGeometry(0.38, 1.85, 0.38);
  const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
  leftPillar.position.set(6.55, 0.92, -2.6);
  leftPillar.castShadow = true;
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
  rightPillar.position.set(7.65, 0.92, -2.6);
  rightPillar.castShadow = true;
  group.add(rightPillar);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.32, 0.48), stoneMat);
  lintel.position.set(7.1, 1.92, -2.6);
  lintel.castShadow = true;
  group.add(lintel);

  const altarCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#9333EA',
      emissiveIntensity: 0.85,
      metalness: 0.4,
      roughness: 0.15,
    })
  );
  altarCrystal.position.set(7.1, 1.05, -2.6);
  altarCrystal.castShadow = true;
  group.add(altarCrystal);

  return {
    group,
    update: (elapsed) => {
      altarCrystal.position.y = 1.08 + Math.sin(elapsed * 2.6) * 0.16;
      altarCrystal.rotation.y = elapsed * 1.8;
    },
  };
}
