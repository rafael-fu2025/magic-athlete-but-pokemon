import * as THREE from 'three';
import { RACERS, type RacerId } from '@magic-athlete-pokemon/shared';
import { loadPokemonImage } from './textures';

const MASK_SIZE = 128;
const MARGIN_PX = 8;
const WORLD_SIZE = 1.32;
const EXTRUDE_DEPTH = 0.13;

interface CachedExtrudedData {
  geometry: THREE.ExtrudeGeometry;
  artTexture: THREE.CanvasTexture;
}

const extrudedCache = new Map<RacerId, CachedExtrudedData>();
const pendingCallbacks = new Map<RacerId, Array<(data: CachedExtrudedData) => void>>();

let fallbackGeoCache: THREE.ExtrudeGeometry | null = null;

function getFallbackGeometry(): THREE.ExtrudeGeometry {
  if (fallbackGeoCache) return fallbackGeoCache;
  const shape = new THREE.Shape();
  shape.absarc(0, 0.56, 0.44, 0, Math.PI * 2, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: EXTRUDE_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -EXTRUDE_DEPTH / 2);
  fallbackGeoCache = geo;
  return geo;
}

/** Circular dilation of binary mask to fuse thin limbs/tails and create a clean die-cut rim */
function dilateMask(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const r2 = radius * radius;
  const offsets: Array<[number, number]> = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) offsets.push([dx, dy]);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!src[y * w + x]) continue;
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 1 && nx < w - 1 && ny >= 1 && ny < h - 1) {
          out[ny * w + nx] = 1;
        }
      }
    }
  }
  return out;
}

/** Keep only the largest 4-connected component so ExtrudeGeometry has one clean manifold contour */
function keepLargestComponent(mask: Uint8Array, w: number, h: number): Uint8Array {
  const visited = new Uint8Array(w * h);
  let bestPixels: number[] = [];
  const queue = new Int32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    const comp: number[] = [];

    while (head < tail) {
      const idx = queue[head++];
      comp.push(idx);
      const x = idx % w;
      const y = (idx / w) | 0;
      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    if (comp.length > bestPixels.length) {
      bestPixels = comp;
    }
  }

  const clean = new Uint8Array(w * h);
  for (const idx of bestPixels) clean[idx] = 1;
  return clean;
}

/** Moore-Neighbor contour tracing around the outer boundary of a binary mask */
function traceOuterContour(mask: Uint8Array, w: number, h: number): Array<[number, number]> {
  let startX = -1;
  let startY = -1;
  outer: for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (mask[y * w + x]) {
        startX = x;
        startY = y;
        break outer;
      }
    }
  }
  if (startX === -1) return [];

  // 8 clockwise Moore neighbors starting from West (index 0)
  const dx = [-1, -1, 0, 1, 1, 1, 0, -1];
  const dy = [0, -1, -1, -1, 0, 1, 1, 1];

  const contour: Array<[number, number]> = [[startX, startY]];
  let cx = startX;
  let cy = startY;
  let backDir = 0; // Came from west (which is empty)
  const maxSteps = w * h;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const dir = (backDir + 1 + k) % 8;
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx]) {
        cx = nx;
        cy = ny;
        backDir = (dir + 4) % 8;
        if (cx === startX && cy === startY && contour.length > 4) {
          return contour;
        }
        contour.push([cx, cy]);
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  return contour;
}

/** Ramer-Douglas-Peucker simplification for a closed polygon */
function rdpSimplify(pts: Array<[number, number]>, epsilon: number): Array<[number, number]> {
  if (pts.length <= 6) return pts;

  const distToSeg = (
    p: [number, number],
    a: [number, number],
    b: [number, number]
  ): number => {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const lenSq = abx * abx + aby * aby;
    if (lenSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / lenSq));
    return Math.hypot(p[0] - (a[0] + t * abx), p[1] - (a[1] + t * aby));
  };

  const recurse = (arr: Array<[number, number]>): Array<[number, number]> => {
    if (arr.length <= 2) return arr;
    let maxD = 0;
    let idx = 0;
    const first = arr[0];
    const last = arr[arr.length - 1];
    for (let i = 1; i < arr.length - 1; i++) {
      const d = distToSeg(arr[i], first, last);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon) {
      const left = recurse(arr.slice(0, idx + 1));
      const right = recurse(arr.slice(idx));
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };

  const mid = Math.floor(pts.length / 2);
  const firstHalf = recurse(pts.slice(0, mid + 1));
  const secondHalf = recurse([...pts.slice(mid), pts[0]]);
  return [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
}

/** One pass of closed-loop Chaikin smoothing for silky-clean 3D extruded bevels */
function smoothClosed(pts: Array<[number, number]>): Array<[number, number]> {
  if (pts.length < 4) return pts;
  const out: Array<[number, number]> = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
    out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  return out;
}

/** Build the 3D extruded Pokémon silhouette geometry + exact UV-mapped artwork texture */
function buildExtrudedFromImage(img: HTMLImageElement): CachedExtrudedData {
  // 1. Sample alpha silhouette on 128x128 offscreen canvas
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_SIZE;
  maskCanvas.height = MASK_SIZE;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
  mctx.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
  const innerSize = MASK_SIZE - MARGIN_PX * 2;
  mctx.drawImage(img, MARGIN_PX, MARGIN_PX, innerSize, innerSize);

  const imgData = mctx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;
  const rawMask = new Uint8Array(MASK_SIZE * MASK_SIZE);
  for (let i = 0; i < MASK_SIZE * MASK_SIZE; i++) {
    if (imgData[i * 4 + 3] > 28) rawMask[i] = 1;
  }

  // Dilate by 3px for crisp die-cut silhouette rim, then keep largest component
  const dilated = dilateMask(rawMask, MASK_SIZE, MASK_SIZE, 3);
  const clean = keepLargestComponent(dilated, MASK_SIZE, MASK_SIZE);
  const rawContour = traceOuterContour(clean, MASK_SIZE, MASK_SIZE);

  // Build 2D THREE.Shape in world units, grounded at y = 0
  let simplified = rdpSimplify(rawContour, 1.8);
  if (simplified.length > 6) {
    simplified = smoothClosed(simplified);
  }

  const shape = new THREE.Shape();
  let minWorldY = 0;

  if (simplified.length >= 6) {
    const worldPts: Array<[number, number]> = simplified.map(([px, py]) => [
      (px / MASK_SIZE - 0.5) * WORLD_SIZE,
      (1 - py / MASK_SIZE) * WORLD_SIZE,
    ]);
    minWorldY = Math.min(...worldPts.map((p) => p[1]));
    shape.moveTo(worldPts[0][0], worldPts[0][1] - minWorldY);
    for (let i = 1; i < worldPts.length; i++) {
      shape.lineTo(worldPts[i][0], worldPts[i][1] - minWorldY);
    }
    shape.closePath();
  } else {
    // Safe rounded silhouette fallback if contour extraction fails
    shape.absarc(0, 0.56, 0.48, 0, Math.PI * 2, false);
    minWorldY = 0.08;
  }

  // 2. Extrude shape into real 3D geometry with glossy beveled acrylic edges
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: EXTRUDE_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -EXTRUDE_DEPTH / 2);

  // 3. Map exact [0..1] UVs on front & back faces matching the 512x512 artwork canvas
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const u = Math.max(0, Math.min(1, vx / WORLD_SIZE + 0.5));
    const v = Math.max(0, Math.min(1, (vy + minWorldY) / WORLD_SIZE));
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  geometry.computeVertexNormals();

  // 4. Create crisp 512x512 front/back artwork texture (pure white die-cut backing inside silhouette, ZERO card box!)
  const texSize = 512;
  const artCanvas = document.createElement('canvas');
  artCanvas.width = texSize;
  artCanvas.height = texSize;
  const actx = artCanvas.getContext('2d')!;
  actx.fillStyle = '#FFFFFF';
  actx.fillRect(0, 0, texSize, texSize);
  const artMargin = (MARGIN_PX / MASK_SIZE) * texSize;
  const artInner = texSize - artMargin * 2;
  actx.drawImage(img, artMargin, artMargin, artInner, artInner);

  const artTexture = new THREE.CanvasTexture(artCanvas);
  artTexture.colorSpace = THREE.SRGBColorSpace;
  artTexture.anisotropy = 16;
  artTexture.needsUpdate = true;

  return { geometry, artTexture };
}

function makeExtrudedMaterials(
  artTexture: THREE.CanvasTexture,
  playerColor: string
): [THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial] {
  const faceMat = new THREE.MeshStandardMaterial({
    map: artTexture,
    roughness: 0.24,
    metalness: 0.04,
  });
  const sideMat = new THREE.MeshPhysicalMaterial({
    color: playerColor,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  return [faceMat, sideMat];
}

/**
 * Creates a real 3D extruded Pokémon cutout mesh (background removed, silhouette extruded in 3D).
 * Immediately returns a live THREE.Mesh; if the remote PNG is still loading, hot-swaps the
 * traced ExtrudeGeometry and UV-mapped artwork onto the mesh as soon as it arrives.
 */
export function createExtrudedPokemonMesh(racerId: RacerId, playerColor: string): THREE.Mesh {
  const cached = extrudedCache.get(racerId);
  if (cached) {
    const mesh = new THREE.Mesh(cached.geometry, makeExtrudedMaterials(cached.artTexture, playerColor));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Instant sleek extruded placeholder while PokéAPI PNG downloads
  const placeholderMat = new THREE.MeshPhysicalMaterial({
    color: playerColor,
    roughness: 0.28,
    metalness: 0.1,
    clearcoat: 0.7,
  });
  const mesh: THREE.Mesh<THREE.ExtrudeGeometry, THREE.Material[]> = new THREE.Mesh(getFallbackGeometry(), [placeholderMat, placeholderMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const applyData = (data: CachedExtrudedData) => {
    mesh.geometry = data.geometry;
    mesh.material = makeExtrudedMaterials(data.artTexture, playerColor);
  };

  const racer = RACERS[racerId];
  const readyImg = loadPokemonImage(racer.dexNumber, (loadedImg) => {
    let built = extrudedCache.get(racerId);
    if (!built) {
      built = buildExtrudedFromImage(loadedImg);
      extrudedCache.set(racerId, built);
    }
    const cbs = pendingCallbacks.get(racerId) ?? [];
    pendingCallbacks.delete(racerId);
    for (const cb of cbs) cb(built);
  });

  if (readyImg) {
    const built = buildExtrudedFromImage(readyImg);
    extrudedCache.set(racerId, built);
    applyData(built);
  } else {
    const list = pendingCallbacks.get(racerId) ?? [];
    list.push(applyData);
    pendingCallbacks.set(racerId, list);
  }

  return mesh;
}
