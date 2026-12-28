import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  ALL_TRACK_SIDES,
  TRACKS,
  type PublicGameState,
  type RacerId,
  type TrackSide,
} from '@magic-athlete-pokemon/shared';
import {
  createCardBackTexture,
  createCardFaceTexture,
  createDieBumpTexture,
  createDieFaceTexture,
  createGrassTexture,
  createIslandBoardTexture,
  createNameplateTexture,
  createPodiumLabelTexture,
  createSkyDomeTexture,
} from './textures';
import { createExtrudedPokemonMesh } from './StandeeBuilder';
import { buildIslandLandmarks, type IslandLandmarkRig } from './LandmarksBuilder';
import { sfx } from '../lib/sound';

export type CameraPreset = 'table' | 'board' | 'follow' | 'podium' | 'seat';

interface TabletopCanvasProps {
  state: PublicGameState | null;
  viewerId: string | null;
  cameraPreset: CameraPreset;
  canRoll?: boolean;
  onInspectRacer?: (racerId: RacerId) => void;
  onManualRoll?: () => void;
  onCompleteManualMove?: (choiceId: string, spaceIndex: number) => void;
}

const BOARD_W = 11.4;
const BOARD_H = 0.24;
const BOARD_D = 8.55;
const BOARD_CENTER_Z = 1.1;

function spaceToWorld(
  trackSide: TrackSide,
  spaceIndex: number,
  stackOffset = 0,
  stackTotal = 1
): THREE.Vector3 {
  const track = TRACKS[trackSide];
  const sp = track.spaces[spaceIndex] ?? track.spaces[0];
  const wx = sp.x * (BOARD_W * 0.455);
  const wz = BOARD_CENTER_Z + sp.z * (BOARD_D * 0.445);
  if (stackTotal <= 1) return new THREE.Vector3(wx, BOARD_H, wz);
  const angle = (stackOffset / stackTotal) * Math.PI * 2;
  const r = 0.38;
  return new THREE.Vector3(wx + Math.cos(angle) * r, BOARD_H, wz + Math.sin(angle) * r);
}

/** Build step-by-step tile indices between two spaces along the track graph (capped for warps) */
function buildTilePath(trackSide: TrackSide, fromIdx: number, toIdx: number): number[] {
  if (fromIdx === toIdx) return [];
  const track = TRACKS[trackSide];
  const path: number[] = [];
  if (toIdx > fromIdx && toIdx - fromIdx <= 12) {
    let cur = fromIdx;
    let guard = 0;
    while (cur !== toIdx && guard < 12) {
      guard += 1;
      const sp = track.spaces[cur];
      const next = sp?.nextIndex !== undefined ? sp.nextIndex : cur + 1;
      if (next > 30 || next === cur) break;
      path.push(next);
      cur = next;
    }
    if (cur === toIdx) return path;
  } else if (toIdx < fromIdx && fromIdx - toIdx <= 6) {
    let cur = fromIdx;
    let guard = 0;
    while (cur !== toIdx && guard < 6) {
      guard += 1;
      const sp = track.spaces[cur];
      const prev = sp?.prevIndex !== undefined ? sp.prevIndex : cur - 1;
      if (prev < 0 || prev === cur) break;
      path.push(prev);
      cur = prev;
    }
    if (cur === toIdx) return path;
  }
  // Fallback single warp/long jump directly to destination
  return [toIdx];
}

// Target Euler orientation so the rolled face (1..6) points straight UP (+Y)
// BoxGeometry face order: +X (3), -X (4), +Y (1), -Y (6), +Z (2), -Z (5)
function dieTargetRotation(value: number): THREE.Euler {
  switch (value) {
    case 1:
      return new THREE.Euler(0, 0, 0);
    case 6:
      return new THREE.Euler(Math.PI, 0, 0);
    case 2:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 5:
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 3:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 4:
      return new THREE.Euler(0, 0, -Math.PI / 2);
    default:
      return new THREE.Euler(0, 0, 0);
  }
}

interface StandeeActor {
  instanceId: string;
  ownerId: string;
  group: THREE.Group;
  racerId: RacerId;
  standeeMesh: THREE.Mesh;
  colliderMesh: THREE.Mesh;
  dizzyGroup: THREE.Group;
  spaceIndex: number;
  currentPos: THREE.Vector3;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  waypoints: THREE.Vector3[];
  hopStepCount: number;
  hopDelay: number;
  hopT: number;
  squashT: number;
  tripped: boolean;
  finishedPlace: 1 | 2 | null;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export const TabletopCanvas: React.FC<TabletopCanvasProps> = ({
  state,
  viewerId,
  cameraPreset,
  canRoll = false,
  onInspectRacer,
  onManualRoll,
  onCompleteManualMove,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<PublicGameState | null>(state);
  const viewerIdRef = useRef<string | null>(viewerId);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const canRollRef = useRef<boolean>(canRoll);
  const inspectRef = useRef(onInspectRacer);
  const manualRollRef = useRef(onManualRoll);
  const completeManualMoveRef = useRef(onCompleteManualMove);
  const lastRollKeyRef = useRef<string>('');

  stateRef.current = state;
  viewerIdRef.current = viewerId;
  presetRef.current = cameraPreset;
  canRollRef.current = canRoll;
  inspectRef.current = onInspectRacer;
  manualRollRef.current = onManualRoll;
  completeManualMoveRef.current = onCompleteManualMove;

  const syncSceneRef = useRef<((st: PublicGameState | null) => void) | null>(null);
  const applyCameraRef = useRef<((preset: CameraPreset) => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 1. Renderer & Scene
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#BAE6FD', 34, 78);

    // Tropical Alola Sky Dome
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(68, 24, 16),
      new THREE.MeshBasicMaterial({ map: createSkyDomeTexture(), side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // Stylized drifting tropical clouds overhead
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 1,
      transparent: true,
      opacity: 0.82,
    });
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const cg = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (b === 1 ? 0.5 : 0), 10, 10), cloudMat);
        puff.position.set((b - 1) * 1.4, b === 1 ? 0.35 : 0, 0);
        puff.scale.set(1.2, 0.55, 0.9);
        cg.add(puff);
      }
      const a = (i / 6) * Math.PI * 2;
      cg.position.set(Math.cos(a) * 26, 15 + (i % 3) * 2.5, Math.sin(a) * 26);
      cloudsGroup.add(cg);
      clouds.push(cg);
    }
    scene.add(cloudsGroup);

    const camera = new THREE.PerspectiveCamera(
      43,
      container.clientWidth / container.clientHeight,
      0.1,
      140
    );
    camera.position.set(0, 14.4, 14.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.14;
    controls.minDistance = 5.2;
    controls.maxDistance = 27;
    controls.target.set(0, 0.2, 0.2);

    // 2. Warm Tropical Sunlight & Hemisphere Lighting
    const hemi = new THREE.HemisphereLight('#FFFDF5', '#1F5C28', 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF6D8', 1.48);
    sun.position.set(11, 19, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    const d = 17;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.48);
    rimLight.position.set(-12, 9, -11);
    scene.add(rimLight);

    // 3. Lush Grass Tabletop + Warm Wooden Stadium Rim
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(92, 92),
      new THREE.MeshStandardMaterial({
        map: createGrassTexture(),
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // Octagonal warm wood tabletop border framing the play area
    const tableRim = new THREE.Mesh(
      new THREE.RingGeometry(15.5, 16.9, 8),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.65, metalness: 0.08 })
    );
    tableRim.rotation.x = -Math.PI / 2;
    tableRim.rotation.z = Math.PI / 8;
    tableRim.position.set(0, 0.02, -1.6);
    tableRim.receiveShadow = true;
    scene.add(tableRim);

    // 4. Active Island Board & 3 Staged Island Boards
    const boardSideMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.52 });
    const activeBoardMat = new THREE.MeshStandardMaterial({
      map: createIslandBoardTexture('melemele'),
      roughness: 0.4,
      metalness: 0.04,
    });
    const activeBoardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W, BOARD_H, BOARD_D),
      [boardSideMat, boardSideMat, activeBoardMat, boardSideMat, boardSideMat, boardSideMat]
    );
    activeBoardMesh.position.set(0, BOARD_H / 2, BOARD_CENTER_Z);
    activeBoardMesh.castShadow = true;
    activeBoardMesh.receiveShadow = true;
    scene.add(activeBoardMesh);

    const stagedBoardsGroup = new THREE.Group();
    scene.add(stagedBoardsGroup);
    const stagedBoardMeshes: Record<TrackSide, THREE.Mesh> = {} as Record<TrackSide, THREE.Mesh>;
    for (const side of ALL_TRACK_SIDES) {
      const topMat = new THREE.MeshStandardMaterial({
        map: createIslandBoardTexture(side),
        roughness: 0.45,
      });
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_W * 0.48, 0.14, BOARD_D * 0.48),
        [boardSideMat, boardSideMat, topMat, boardSideMat, boardSideMat, boardSideMat]
      );
      m.castShadow = true;
      m.receiveShadow = true;
      stagedBoardMeshes[side] = m;
      stagedBoardsGroup.add(m);
    }

    // 3D Island Landmarks mounted on active board
    let currentLandmarkTrack: TrackSide | null = null;
    let landmarkRig: IslandLandmarkRig | null = null;

    // Active tile pulsing highlight ring
    const activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.62, 32),
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.set(0, BOARD_H + 0.03, BOARD_CENTER_Z);
    activeRing.visible = false;
    scene.add(activeRing);

    // 3D Target Arrow Beacon (appears after die stops for manual grab-and-place movement!)
    const targetArrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#CA8A04',
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.15,
    });
    const arrowRingMat = new THREE.MeshBasicMaterial({
      color: '#FDE047',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 16), arrowMat);
    arrowCone.rotation.x = Math.PI; // Point straight down at target tile
    arrowCone.position.y = 1.45;
    arrowCone.castShadow = true;
    targetArrowGroup.add(arrowCone);

    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.68, 16), arrowMat);
    arrowShaft.position.y = 2.08;
    arrowShaft.castShadow = true;
    targetArrowGroup.add(arrowShaft);

    const arrowGroundRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.66, 32), arrowRingMat);
    arrowGroundRing.rotation.x = -Math.PI / 2;
    arrowGroundRing.position.y = 0.04;
    targetArrowGroup.add(arrowGroundRing);

    const arrowHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 2.5, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    arrowHitMesh.position.y = 1.25;
    targetArrowGroup.add(arrowHitMesh);

    targetArrowGroup.visible = false;
    scene.add(targetArrowGroup);

    // Subtle ground drop reticle shown underneath a lifted/dragged Pokémon standee
    const dragShadowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 24),
      new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      })
    );
    dragShadowRing.rotation.x = -Math.PI / 2;
    dragShadowRing.visible = false;
    scene.add(dragShadowRing);

    // 5. 3D 1st/2nd/3rd Podium next to the active board (left side)
    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(-8.65, 0, 0.4);
    podiumGroup.rotation.y = 0.25;
    const podiumConfigs = [
      { x: -0.98, h: 0.92, color: '#38A1F3', rank: '2', sub: '2ND' },
      { x: 0, h: 1.38, color: '#F59E0B', rank: '1', sub: '1ST' },
      { x: 0.98, h: 0.68, color: '#22C55E', rank: '3', sub: '3RD' },
    ];
    for (const pc of podiumConfigs) {
      const sideMat = new THREE.MeshStandardMaterial({ color: pc.color, roughness: 0.42 });
      const frontMat = new THREE.MeshStandardMaterial({
        map: createPodiumLabelTexture(pc.rank, pc.sub, pc.color, pc.h / 0.95),
        roughness: 0.36,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: createPodiumLabelTexture(pc.rank, pc.sub, pc.color, 1),
        roughness: 0.38,
      });
      // BoxGeometry faces: +X, -X, +Y (top), -Y, +Z (front), -Z (back)
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, pc.h, 0.96),
        [sideMat, sideMat, topMat, sideMat, frontMat, frontMat]
      );
      box.position.set(pc.x, pc.h / 2, 0);
      box.castShadow = true;
      box.receiveShadow = true;
      podiumGroup.add(box);
    }
    scene.add(podiumGroup);

    // 6. 3D Gold/Silver Medal Stacks & Z-Crystal Pile (right side of board)
    const bankGroup = new THREE.Group();
    bankGroup.position.set(8.15, 0, -0.2);
    scene.add(bankGroup);

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      metalness: 0.74,
      roughness: 0.22,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      metalness: 0.76,
      roughness: 0.24,
    });
    const zCrystalMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.42,
      metalness: 0.3,
      roughness: 0.16,
    });

    const rebuildBank = (goldCount: number, silverCount: number) => {
      while (bankGroup.children.length > 0) bankGroup.remove(bankGroup.children[0]);
      const discGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 24);
      for (let i = 0; i < goldCount; i++) {
        const m = new THREE.Mesh(discGeo, goldMat);
        m.position.set(0, 0.08 + i * 0.15, -0.8);
        m.castShadow = true;
        bankGroup.add(m);
      }
      for (let i = 0; i < silverCount; i++) {
        const m = new THREE.Mesh(discGeo, silverMat);
        m.position.set(0, 0.08 + i * 0.15, 0.65);
        m.castShadow = true;
        bankGroup.add(m);
      }
      const crystalGeo = new THREE.OctahedronGeometry(0.38, 0);
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(crystalGeo, zCrystalMat);
        const a = (i / 4) * Math.PI * 2;
        c.position.set(Math.cos(a) * 0.40, 0.34, 1.55 + Math.sin(a) * 0.40);
        c.rotation.set(0.2 * i, a, 0.15);
        c.castShadow = true;
        bankGroup.add(c);
      }
    };
    rebuildBank(4, 4);

    // 7. 3D Landing Sparkle Particle System
    const sparksGroup = new THREE.Group();
    scene.add(sparksGroup);
    const sparks: SparkParticle[] = [];
    const sparkGeo = new THREE.OctahedronGeometry(0.09, 0);

    const spawnLandingSparks = (pos: THREE.Vector3, colorHex = '#FDE047', count = 7) => {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(sparkGeo, mat.clone());
        mesh.position.set(pos.x, pos.y + 0.12, pos.z);
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 1.1 + Math.random() * 1.4;
        sparksGroup.add(mesh);
        sparks.push({
          mesh,
          vel: new THREE.Vector3(Math.cos(a) * speed, 1.8 + Math.random() * 1.3, Math.sin(a) * speed),
          life: 0,
          maxLife: 0.48 + Math.random() * 0.2,
        });
      }
    };

    // 8. Dynamic Groups: Standees, Player Seats, Tabletop 3D Die
    const standeesGroup = new THREE.Group();
    scene.add(standeesGroup);
    const standees = new Map<string, StandeeActor>();

    const seatsGroup = new THREE.Group();
    scene.add(seatsGroup);
    const clickableMeshes: Array<{ mesh: THREE.Object3D; racerId: RacerId; baseY: number }> = [];
    let hoveredMesh: THREE.Object3D | null = null;

    // Dedicated 3D Wooden & Felt Dice Tray (cleanly separated from Z-Crystals & board!)
    const TRAY_X = 7.65;
    const TRAY_Z = 4.45;
    const TRAY_W = 2.65;
    const TRAY_D = 2.35;
    const TRAY_FLOOR_Y = 0.09;
    const DIE_HALF = 0.44;

    const trayGroup = new THREE.Group();
    trayGroup.position.set(TRAY_X, 0, TRAY_Z);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.58, metalness: 0.08 });
    const feltMat = new THREE.MeshStandardMaterial({ color: '#065F46', roughness: 0.96, metalness: 0.0 });

    const trayFloor = new THREE.Mesh(new THREE.BoxGeometry(TRAY_W, TRAY_FLOOR_Y, TRAY_D), feltMat);
    trayFloor.position.y = TRAY_FLOOR_Y / 2;
    trayFloor.receiveShadow = true;
    trayGroup.add(trayFloor);

    const wallH = 0.26;
    const wallT = 0.16;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(TRAY_W + wallT * 2, wallH, wallT), woodMat);
    northWall.position.set(0, wallH / 2, -TRAY_D / 2 - wallT / 2);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    trayGroup.add(northWall);

    const southWall = northWall.clone();
    southWall.position.z = TRAY_D / 2 + wallT / 2;
    trayGroup.add(southWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, TRAY_D), woodMat);
    westWall.position.set(-TRAY_W / 2 - wallT / 2, wallH / 2, 0);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    trayGroup.add(westWall);

    const eastWall = westWall.clone();
    eastWall.position.x = TRAY_W / 2 + wallT / 2;
    trayGroup.add(eastWall);

    const dieReadyRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.76, 28),
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      })
    );
    dieReadyRing.rotation.x = -Math.PI / 2;
    dieReadyRing.position.set(0, TRAY_FLOOR_Y + 0.015, 0);
    dieReadyRing.visible = false;
    trayGroup.add(dieReadyRing);

    scene.add(trayGroup);

    // Realistic Rounded-Edge Clearcoat Acrylic 3D Die with Recessed Pips
    const makeDieMaterials = (color: string) =>
      [3, 4, 1, 6, 2, 5].map(
        (n) =>
          new THREE.MeshPhysicalMaterial({
            map: createDieFaceTexture(n, color),
            bumpMap: createDieBumpTexture(n),
            bumpScale: 0.04,
            roughness: 0.22,
            metalness: 0.02,
            clearcoat: 0.88,
            clearcoatRoughness: 0.12,
          })
      );

    const dieGeo = new RoundedBoxGeometry(DIE_HALF * 2, DIE_HALF * 2, DIE_HALF * 2, 4, 0.11);
    const tableDie = new THREE.Mesh(dieGeo, makeDieMaterials('#7C3AED'));
    tableDie.position.set(TRAY_X, TRAY_FLOOR_Y + DIE_HALF, TRAY_Z);
    tableDie.castShadow = true;
    tableDie.receiveShadow = true;
    scene.add(tableDie);

    // Rigid-body-style damped gravity, wall-bounce, friction & quaternion SLERP settle state
    const dieAnim = {
      active: false,
      awaitingServerValue: false,
      elapsed: 0,
      settleStart: 0.98,
      duration: 1.48,
      pos: new THREE.Vector3(TRAY_X, TRAY_FLOOR_Y + DIE_HALF, TRAY_Z),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      settleQuat: new THREE.Quaternion(),
      targetQuat: new THREE.Quaternion(),
      bounces: 0,
    };

    // Tactile manual grab-and-toss state for the 3D Die
    const dieDrag = {
      active: false,
      pos: new THREE.Vector3(TRAY_X, TRAY_FLOOR_Y + DIE_HALF, TRAY_Z),
      samples: [] as Array<{ x: number; z: number; t: number }>,
    };

    // Tactile manual grab-and-place state for the player's 3D Pokémon Standee
    const standeeDrag = {
      active: false,
      actor: null as StandeeActor | null,
      choiceId: '',
      targetSpace: 0,
      targetWorld: new THREE.Vector3(),
      originWorld: new THREE.Vector3(),
      curWorld: new THREE.Vector3(),
      velX: 0,
      velZ: 0,
      inSnapZone: false,
    };

    const setDieTargetFace = (value: number) => {
      const yaw = (Math.random() - 0.5) * 0.45;
      const baseEuler = dieTargetRotation(value);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const qFace = new THREE.Quaternion().setFromEuler(baseEuler);
      dieAnim.targetQuat.copy(qYaw).multiply(qFace);
    };

    const launchManualDieToss = (
      releasePos: THREE.Vector3,
      throwVelX: number,
      throwVelZ: number,
      color: string
    ) => {
      tableDie.material = makeDieMaterials(color);
      dieAnim.active = true;
      dieAnim.awaitingServerValue = true;
      dieAnim.elapsed = 0;
      dieAnim.bounces = 0;
      dieAnim.pos.copy(releasePos);
      // Clamp release horizontally over tray so the die always lands inside the tray
      dieAnim.pos.x = Math.max(TRAY_X - 1.1, Math.min(TRAY_X + 1.1, dieAnim.pos.x));
      dieAnim.pos.z = Math.max(TRAY_Z - 0.95, Math.min(TRAY_Z + 0.95, dieAnim.pos.z));
      dieAnim.pos.y = Math.max(TRAY_FLOOR_Y + DIE_HALF + 1.35, releasePos.y);

      const speed = Math.hypot(throwVelX, throwVelZ);
      const vx = speed > 0.35 ? Math.max(-5.5, Math.min(5.5, throwVelX)) : (Math.random() - 0.5) * 2.2;
      const vz = speed > 0.35 ? Math.max(-5.5, Math.min(5.5, throwVelZ)) : (Math.random() - 0.5) * 2.2;
      dieAnim.vel.set(vx, 0.8 + Math.min(1.6, speed * 0.22), vz);
      dieAnim.angVel.set(
        9.5 + Math.abs(vz) * 1.6 + Math.random() * 4.0,
        7.5 + Math.random() * 4.0,
        9.0 + Math.abs(vx) * 1.6 + Math.random() * 4.0
      );
      dieAnim.quat.copy(tableDie.quaternion);
      dieAnim.settleQuat.copy(dieAnim.quat);
      setDieTargetFace(1);
    };

    const triggerDieRoll = (value: number, color: string) => {
      // If a manual player toss is already mid-flight, lock its landing face seamlessly without resetting!
      if (dieAnim.active && dieAnim.awaitingServerValue) {
        tableDie.material = makeDieMaterials(color);
        setDieTargetFace(value);
        dieAnim.awaitingServerValue = false;
        return;
      }
      tableDie.material = makeDieMaterials(color);
      dieAnim.active = true;
      dieAnim.awaitingServerValue = false;
      dieAnim.elapsed = 0;
      dieAnim.bounces = 0;
      dieAnim.pos.set(
        TRAY_X - 0.62 + (Math.random() - 0.5) * 0.25,
        TRAY_FLOOR_Y + DIE_HALF + 2.35,
        TRAY_Z + 0.52 + (Math.random() - 0.5) * 0.25
      );
      dieAnim.vel.set(
        1.55 + Math.random() * 0.7,
        0.95 + Math.random() * 0.35,
        -1.35 + (Math.random() - 0.5) * 0.7
      );
      dieAnim.angVel.set(
        10.5 + Math.random() * 4.5,
        8.2 + Math.random() * 4.0,
        9.4 + Math.random() * 4.5
      );
      dieAnim.quat.setFromEuler(
        new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI)
      );
      setDieTargetFace(value);
      dieAnim.settleQuat.copy(dieAnim.quat);
    };

    // Camera transition target
    const camGoalPos = new THREE.Vector3(0, 13.0, 13.0);
    const camGoalTarget = new THREE.Vector3(0, 0.2, 0.2);
    let camTransitioning = false;

    const applyCameraPreset = (preset: CameraPreset) => {
      const st = stateRef.current;
      if (preset === 'board') {
        camGoalPos.set(0, 9.8, 7.6);
        camGoalTarget.set(0, 0.2, BOARD_CENTER_Z);
      } else if (preset === 'podium') {
        camGoalPos.set(-6.0, 4.4, 4.9);
        camGoalTarget.set(-8.65, 1.1, 0.4);
      } else if (preset === 'seat') {
        camGoalPos.set(0, 8.6, -12.0);
        camGoalTarget.set(0, 0.2, -2.5);
      } else if (preset === 'follow' && st?.currentTurnRacerInstanceId) {
        const actor = standees.get(st.currentTurnRacerInstanceId);
        if (actor) {
          camGoalTarget.copy(actor.targetPos).add(new THREE.Vector3(0, 0.6, 0));
          camGoalPos.copy(actor.targetPos).add(new THREE.Vector3(0, 5.2, 5.2));
        }
      } else {
        camGoalPos.set(0, 14.6, 14.8);
        camGoalTarget.set(0, 0.2, -1.1);
      }
      camTransitioning = true;
    };
    applyCameraRef.current = applyCameraPreset;

    // 9. Sync Function: updates boards, landmarks, standees, tile-by-tile hops, seats, medals & dice
    const syncScene = (st: PublicGameState | null) => {
      const currentTrack: TrackSide = st?.currentTrack ?? 'melemele';
      activeBoardMat.map = createIslandBoardTexture(currentTrack);
      activeBoardMat.needsUpdate = true;
      if (currentLandmarkTrack !== currentTrack) {
        if (landmarkRig) scene.remove(landmarkRig.group);
        landmarkRig = buildIslandLandmarks(currentTrack, BOARD_H, BOARD_CENTER_Z);
        scene.add(landmarkRig.group);
        currentLandmarkTrack = currentTrack;
      }

      const otherSides = ALL_TRACK_SIDES.filter((s) => s !== currentTrack);
      for (const side of ALL_TRACK_SIDES) {
        const m = stagedBoardMeshes[side];
        const idx = otherSides.indexOf(side);
        if (idx === -1) {
          m.visible = false;
        } else {
          m.visible = true;
          m.position.set((idx - 1) * 6.4, 0.08, -10.35);
          m.rotation.y = (idx - 1) * -0.08;
        }
      }

      if (!st) return;

      rebuildBank(st.goldStack.length, st.silverStack.length);

      let justRolled = false;
      if (st.lastDieRoll) {
        const rollKey = `${st.raceNumber}:${st.lastDieRoll.racerInstanceId}:${st.lastDieRoll.value}:${st.log.length}`;
        if (rollKey !== lastRollKeyRef.current) {
          lastRollKeyRef.current = rollKey;
          const roller = st.players.find((p) => p.id === st.lastDieRoll!.playerId);
          triggerDieRoll(st.lastDieRoll.value, roller?.color ?? '#EF4444');
          justRolled = true;
        }
      }

      // Rebuild player seats & 3D tabletop cards along the back rim
      while (seatsGroup.children.length > 0) seatsGroup.remove(seatsGroup.children[0]);
      clickableMeshes.length = 0;

      const cardGeo = new THREE.BoxGeometry(1.15, 0.03, 1.58);
      const cardBackMat = new THREE.MeshStandardMaterial({
        map: createCardBackTexture(),
        roughness: 0.34,
      });
      const cardEdgeMat = new THREE.MeshStandardMaterial({ color: '#0F172A' });

      const activeTurnPlayerId = st.turnOrder[st.currentTurnPlayerIndex];
      const pCount = Math.max(1, st.players.length);

      st.players.forEach((p, idx) => {
        const spread = Math.min(16, pCount * 3.4);
        const x = pCount === 1 ? 0 : -spread / 2 + (idx / (pCount - 1)) * spread;
        const z = -5.75;

        const seat = new THREE.Group();
        seat.position.set(x, 0, z);

        const plateMat = new THREE.MeshStandardMaterial({
          map: createNameplateTexture(p.name, p.color, p.points, p.id === activeTurnPlayerId),
          roughness: 0.4,
        });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), plateMat);
        plate.rotation.x = -Math.PI / 2;
        plate.position.set(0, 0.02, 0.15);
        seat.add(plate);

        const handCount = p.hand.length;
        for (let hIdx = 0; hIdx < handCount; hIdx++) {
          const cardMesh = new THREE.Mesh(cardGeo, [
            cardEdgeMat,
            cardEdgeMat,
            cardBackMat,
            cardBackMat,
            cardEdgeMat,
            cardEdgeMat,
          ]);
          cardMesh.position.set((hIdx - (handCount - 1) / 2) * 0.62, 0.02 + hIdx * 0.012, -0.92);
          cardMesh.rotation.y = (hIdx - (handCount - 1) / 2) * -0.06;
          cardMesh.castShadow = true;
          seat.add(cardMesh);
        }

        const myActive = st.activeRacers.find((r) => r.ownerId === p.id && !r.eliminated);
        if (myActive) {
          const faceMat = new THREE.MeshStandardMaterial({
            map: createCardFaceTexture(myActive.racerId),
            roughness: 0.35,
          });
          const faceCard = new THREE.Mesh(cardGeo, [
            cardEdgeMat,
            cardEdgeMat,
            faceMat,
            cardBackMat,
            cardEdgeMat,
            cardEdgeMat,
          ]);
          faceCard.position.set(0, 0.03, 1.48);
          faceCard.castShadow = true;
          seat.add(faceCard);
          clickableMeshes.push({ mesh: faceCard, racerId: myActive.racerId, baseY: 0.03 });
        }

        const miniDisc = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16);
        p.goldChips.forEach((_, gi) => {
          const m = new THREE.Mesh(miniDisc, goldMat);
          m.position.set(1.15, 0.05 + gi * 0.09, 0.85);
          seat.add(m);
        });
        p.silverChips.forEach((_, si) => {
          const m = new THREE.Mesh(miniDisc, silverMat);
          m.position.set(1.15, 0.05 + si * 0.09, 1.4);
          seat.add(m);
        });
        for (let bi = 0; bi < Math.min(p.bronzeChips, 6); bi++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), zCrystalMat);
          c.position.set(-1.15, 0.16 + bi * 0.18, 1.15);
          seat.add(c);
        }

        seatsGroup.add(seat);
      });

      // Update / Create 3D Pokémon Standee Meeples
      const activeIds = new Set(st.activeRacers.filter((r) => !r.eliminated).map((r) => r.instanceId));
      for (const [id, actor] of standees.entries()) {
        if (!activeIds.has(id)) {
          standeesGroup.remove(actor.group);
          standees.delete(id);
        }
      }

      const bySpace = new Map<number, string[]>();
      for (const r of st.activeRacers) {
        if (r.eliminated || r.finishedPlace !== null) continue;
        const arr = bySpace.get(r.position) ?? [];
        arr.push(r.instanceId);
        bySpace.set(r.position, arr);
      }

      for (const r of st.activeRacers) {
        if (r.eliminated) continue;
        const owner = st.players.find((p) => p.id === r.ownerId);
        const pColor = owner?.color ?? '#EF4444';

        let desiredPos: THREE.Vector3;
        if (r.finishedPlace === 1) {
          desiredPos = new THREE.Vector3(-8.65, 1.38, 0.4);
        } else if (r.finishedPlace === 2) {
          desiredPos = new THREE.Vector3(-9.60, 0.92, 0.65);
        } else {
          const stack = bySpace.get(r.position) ?? [r.instanceId];
          desiredPos = spaceToWorld(currentTrack, r.position, stack.indexOf(r.instanceId), stack.length);
        }

        let actor = standees.get(r.instanceId);
        if (!actor || actor.racerId !== r.racerId) {
          if (actor) standeesGroup.remove(actor.group);

          const group = new THREE.Group();

          const baseMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.48, 0.16, 24),
            new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.32, metalness: 0.18 })
          );
          baseMesh.position.y = 0.08;
          baseMesh.castShadow = true;
          baseMesh.receiveShadow = true;
          group.add(baseMesh);

          const standeeMesh = createExtrudedPokemonMesh(r.racerId, pColor);
          standeeMesh.position.y = 0.16;
          group.add(standeeMesh);

          const colliderMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.56, 0.56, 1.5, 12),
            new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
          );
          colliderMesh.position.y = 0.78;
          group.add(colliderMesh);

          const dizzyGroup = new THREE.Group();
          dizzyGroup.position.y = 1.55;
          dizzyGroup.visible = false;
          const starGeo = new THREE.OctahedronGeometry(0.09, 0);
          const starMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
          for (let s = 0; s < 3; s++) {
            const sm = new THREE.Mesh(starGeo, starMat);
            const a = (s / 3) * Math.PI * 2;
            sm.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
            dizzyGroup.add(sm);
          }
          group.add(dizzyGroup);

          group.position.copy(desiredPos);
          standeesGroup.add(group);

          actor = {
            instanceId: r.instanceId,
            ownerId: r.ownerId,
            group,
            racerId: r.racerId,
            standeeMesh,
            colliderMesh,
            dizzyGroup,
            spaceIndex: r.position,
            currentPos: desiredPos.clone(),
            startPos: desiredPos.clone(),
            targetPos: desiredPos.clone(),
            waypoints: [],
            hopStepCount: 0,
            hopDelay: 0,
            hopT: 1,
            squashT: 1,
            tripped: r.tripped,
            finishedPlace: r.finishedPlace,
          };
          standees.set(r.instanceId, actor);
        } else {
          if (actor.spaceIndex !== r.position || actor.targetPos.distanceTo(desiredPos) > 0.06) {
            // Queue sequential tile-by-tile hops!
            const stepIndices =
              r.finishedPlace !== null
                ? []
                : buildTilePath(currentTrack, actor.spaceIndex, r.position);
            const q: THREE.Vector3[] = [];
            for (let si = 0; si < stepIndices.length; si++) {
              const isLast = si === stepIndices.length - 1;
              q.push(isLast ? desiredPos.clone() : spaceToWorld(currentTrack, stepIndices[si]));
            }
            if (q.length === 0) q.push(desiredPos.clone());
            actor.waypoints = q;
            actor.spaceIndex = r.position;
            actor.hopStepCount = 0;
            // Sync standee launch smoothly after the 3D die settles
            actor.hopDelay = justRolled ? 1.38 : 0;
            if (actor.hopT >= 1 && actor.hopDelay <= 0) {
              actor.startPos.copy(actor.currentPos);
              actor.targetPos.copy(actor.waypoints.shift()!);
              actor.hopT = 0;
            }
          }
          actor.tripped = r.tripped;
          actor.finishedPlace = r.finishedPlace;
        }

        clickableMeshes.push({ mesh: actor.standeeMesh, racerId: r.racerId, baseY: 0.16 });
      }

      if (st.currentTurnRacerInstanceId) {
        const curActor = standees.get(st.currentTurnRacerInstanceId);
        if (curActor && curActor.finishedPlace === null) {
          activeRing.visible = true;
          activeRing.position.set(curActor.targetPos.x, BOARD_H + 0.03, curActor.targetPos.z);
        } else {
          activeRing.visible = false;
        }
      } else {
        activeRing.visible = false;
      }

      // Auto-frame Podium on RACE_SUMMARY / GAME_OVER
      if (st.phase === 'RACE_SUMMARY' || st.phase === 'GAME_OVER') {
        applyCameraPreset('podium');
      } else if (presetRef.current === 'follow') {
        applyCameraPreset('follow');
      }
    };
    syncSceneRef.current = syncScene;
    syncScene(stateRef.current);

    // 10. Raycasting for Manual 3D Die Grab-and-Toss, Standee Grab-and-Place & Card Inspect
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dieDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TRAY_FLOOR_Y + DIE_HALF + 1.85));
    const boardDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BOARD_H + 0.05));
    const dragHitPt = new THREE.Vector3();
    let downX = 0;
    let downY = 0;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
    };

    const getMyManualMoveChoice = () => {
      const st = stateRef.current;
      const vid = viewerIdRef.current;
      if (!st || !vid || !st.pendingChoice) return null;
      if (st.pendingChoice.type !== 'MANUAL_MOVE') return null;
      if (st.pendingChoice.playerId !== vid) return null;
      if (dieAnim.active) return null; // Wait until the 3D die stops before moving!
      return st.pendingChoice;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      camTransitioning = false;
      updatePointerNdc(e);

      // A) Grab 3D Die to manually shake & toss when it's our turn to roll!
      if (canRollRef.current && !dieAnim.active && !dieDrag.active) {
        const dieHits = raycaster.intersectObjects([tableDie, trayFloor], false);
        if (dieHits.length > 0) {
          dieDrag.active = true;
          controls.enabled = false;
          dieDrag.pos.set(tableDie.position.x, TRAY_FLOOR_Y + DIE_HALF + 1.85, tableDie.position.z);
          dieDrag.samples = [{ x: dieDrag.pos.x, z: dieDrag.pos.z, t: performance.now() }];
          sfx.click();
          renderer.domElement.style.cursor = 'grabbing';
          return;
        }
      }

      // B) Grab our 3D Pokémon Standee to place it on the 3D Target Arrow!
      const manualChoice = getMyManualMoveChoice();
      if (manualChoice && manualChoice.manualMoveTargetSpace !== undefined) {
        const myActor = standees.get(manualChoice.racerInstanceId);
        if (myActor) {
          const pieceHits = raycaster.intersectObjects([myActor.colliderMesh, myActor.standeeMesh], false);
          if (pieceHits.length > 0) {
            const st = stateRef.current!;
            standeeDrag.active = true;
            standeeDrag.actor = myActor;
            standeeDrag.choiceId = manualChoice.id;
            standeeDrag.targetSpace = manualChoice.manualMoveTargetSpace;
            standeeDrag.targetWorld.copy(spaceToWorld(st.currentTrack, manualChoice.manualMoveTargetSpace));
            standeeDrag.originWorld.copy(myActor.targetPos);
            standeeDrag.curWorld.copy(myActor.targetPos);
            standeeDrag.velX = 0;
            standeeDrag.velZ = 0;
            standeeDrag.inSnapZone = false;
            controls.enabled = false;
            sfx.cardFlip();
            renderer.domElement.style.cursor = 'grabbing';
            return;
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      // Finish manual 3D Die toss
      if (dieDrag.active) {
        dieDrag.active = false;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grab';

        const now = performance.now();
        const recent = dieDrag.samples.filter((s) => now - s.t <= 140);
        let vx = 0;
        let vz = 0;
        if (recent.length >= 2) {
          const first = recent[0];
          const last = recent[recent.length - 1];
          const dtSec = Math.max(0.02, (last.t - first.t) / 1000);
          vx = (last.x - first.x) / dtSec;
          vz = (last.z - first.z) / dtSec;
        }
        const st = stateRef.current;
        const me = st?.players.find((p) => p.id === viewerIdRef.current);
        launchManualDieToss(dieDrag.pos, vx * 0.72, vz * 0.72, me?.color ?? '#7C3AED');
        manualRollRef.current?.();
        return;
      }

      // Finish manual 3D Pokémon Standee placement
      if (standeeDrag.active && standeeDrag.actor) {
        const actor = standeeDrag.actor;
        const dist = Math.hypot(
          standeeDrag.curWorld.x - standeeDrag.targetWorld.x,
          standeeDrag.curWorld.z - standeeDrag.targetWorld.z
        );
        const choiceId = standeeDrag.choiceId;
        const targetSpace = standeeDrag.targetSpace;
        const targetWorld = standeeDrag.targetWorld.clone();
        const originWorld = standeeDrag.originWorld.clone();

        standeeDrag.active = false;
        standeeDrag.actor = null;
        standeeDrag.inSnapZone = false;
        dragShadowRing.visible = false;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grab';

        if (dist <= 1.55) {
          // Snap cleanly onto the 3D Target Arrow tile!
          actor.spaceIndex = targetSpace;
          actor.currentPos.copy(targetWorld);
          actor.startPos.copy(targetWorld);
          actor.targetPos.copy(targetWorld);
          actor.waypoints = [];
          actor.hopT = 1;
          actor.squashT = 0;
          actor.group.position.copy(targetWorld);
          actor.group.rotation.set(0, 0, 0);
          sfx.hop(3);
          spawnLandingSparks(targetWorld, '#22C55E', 10);
          completeManualMoveRef.current?.(choiceId, targetSpace);
        } else {
          // Spring back smoothly to starting tile
          actor.startPos.copy(standeeDrag.curWorld);
          actor.targetPos.copy(originWorld);
          actor.waypoints = [];
          actor.hopT = 0;
          actor.group.rotation.set(0, 0, 0);
        }
        return;
      }

      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      updatePointerNdc(e);

      // Quick tap directly on 3D Target Arrow also places the piece (accessibility/touch fallback)
      const manualChoice = getMyManualMoveChoice();
      if (manualChoice && manualChoice.manualMoveTargetSpace !== undefined && targetArrowGroup.visible) {
        const arrowHits = raycaster.intersectObjects([arrowHitMesh, arrowCone, arrowShaft], false);
        if (arrowHits.length > 0) {
          const myActor = standees.get(manualChoice.racerInstanceId);
          const st = stateRef.current!;
          const targetWorld = spaceToWorld(st.currentTrack, manualChoice.manualMoveTargetSpace);
          if (myActor) {
            myActor.spaceIndex = manualChoice.manualMoveTargetSpace;
            myActor.currentPos.copy(targetWorld);
            myActor.startPos.copy(targetWorld);
            myActor.targetPos.copy(targetWorld);
            myActor.waypoints = [];
            myActor.hopT = 1;
            myActor.squashT = 0;
            myActor.group.position.copy(targetWorld);
            spawnLandingSparks(targetWorld, '#22C55E', 10);
          }
          sfx.hop(3);
          completeManualMoveRef.current?.(manualChoice.id, manualChoice.manualMoveTargetSpace);
          return;
        }
      }

      const hits = raycaster.intersectObjects(clickableMeshes.map((c) => c.mesh), false);
      if (hits.length > 0) {
        const entry = clickableMeshes.find((c) => c.mesh === hits[0].object);
        if (entry) {
          sfx.cardFlip();
          inspectRef.current?.(entry.racerId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e);

      if (dieDrag.active) {
        if (raycaster.ray.intersectPlane(dieDragPlane, dragHitPt)) {
          const prevX = dieDrag.pos.x;
          const prevZ = dieDrag.pos.z;
          // Keep grabbed die within generous airspace above tray
          dieDrag.pos.x = Math.max(TRAY_X - 1.5, Math.min(TRAY_X + 1.5, dragHitPt.x));
          dieDrag.pos.z = Math.max(TRAY_Z - 1.35, Math.min(TRAY_Z + 1.35, dragHitPt.z));
          dieDrag.pos.y = TRAY_FLOOR_Y + DIE_HALF + 1.85;
          const dx = dieDrag.pos.x - prevX;
          const dz = dieDrag.pos.z - prevZ;
          tableDie.rotation.x += dz * 2.2;
          tableDie.rotation.z -= dx * 2.2;
          const now = performance.now();
          dieDrag.samples.push({ x: dieDrag.pos.x, z: dieDrag.pos.z, t: now });
          if (dieDrag.samples.length > 10) dieDrag.samples.shift();
        }
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      if (standeeDrag.active && standeeDrag.actor) {
        if (raycaster.ray.intersectPlane(boardDragPlane, dragHitPt)) {
          const nextX = Math.max(-BOARD_W * 0.56, Math.min(BOARD_W * 0.56, dragHitPt.x));
          const nextZ = Math.max(BOARD_CENTER_Z - BOARD_D * 0.56, Math.min(BOARD_CENTER_Z + BOARD_D * 0.56, dragHitPt.z));
          standeeDrag.velX = nextX - standeeDrag.curWorld.x;
          standeeDrag.velZ = nextZ - standeeDrag.curWorld.z;
          standeeDrag.curWorld.set(nextX, BOARD_H, nextZ);
          const dist = Math.hypot(
            nextX - standeeDrag.targetWorld.x,
            nextZ - standeeDrag.targetWorld.z
          );
          standeeDrag.inSnapZone = dist <= 1.55;
        }
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      // Hover feedback for grabbable Die, grabbable Standee, 3D Target Arrow, or inspectable Cards
      if (canRollRef.current && !dieAnim.active) {
        const dieHits = raycaster.intersectObjects([tableDie, trayFloor], false);
        if (dieHits.length > 0) {
          hoveredMesh = tableDie;
          renderer.domElement.style.cursor = 'grab';
          return;
        }
      }

      const manualChoice = getMyManualMoveChoice();
      if (manualChoice) {
        const myActor = standees.get(manualChoice.racerInstanceId);
        if (myActor) {
          const pHits = raycaster.intersectObjects([myActor.colliderMesh, myActor.standeeMesh], false);
          if (pHits.length > 0) {
            hoveredMesh = myActor.standeeMesh;
            renderer.domElement.style.cursor = 'grab';
            return;
          }
        }
        if (targetArrowGroup.visible) {
          const aHits = raycaster.intersectObjects([arrowHitMesh, arrowCone], false);
          if (aHits.length > 0) {
            hoveredMesh = null;
            renderer.domElement.style.cursor = 'pointer';
            return;
          }
        }
      }

      const hits = raycaster.intersectObjects(clickableMeshes.map((c) => c.mesh), false);
      hoveredMesh = hits.length > 0 ? hits[0].object : null;
      renderer.domElement.style.cursor = hoveredMesh ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    // 11. 60fps Animation Loop
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Gentle ambient orbit in Lobby backdrop
      const stNow = stateRef.current;
      if (!stNow || stNow.phase === 'LOBBY') {
        const a = elapsed * 0.14;
        camera.position.set(Math.sin(a) * 14.2, 11.8, Math.cos(a) * 14.2);
        controls.target.set(0, 0.3, 0.5);
      } else if (camTransitioning) {
        camera.position.lerp(camGoalPos, Math.min(1, dt * 4.5));
        controls.target.lerp(camGoalTarget, Math.min(1, dt * 4.5));
        if (
          camera.position.distanceTo(camGoalPos) < 0.05 &&
          controls.target.distanceTo(camGoalTarget) < 0.05
        ) {
          camTransitioning = false;
        }
      }
      controls.update();

      // Drift tropical clouds lazily
      cloudsGroup.rotation.y = elapsed * 0.015;
      clouds.forEach((c, idx) => {
        c.position.y = 15 + (idx % 3) * 2.5 + Math.sin(elapsed * 0.5 + idx) * 0.35;
      });

      // Active tile pulse
      if (activeRing.visible) {
        const s = 1 + Math.sin(elapsed * 5.2) * 0.1;
        activeRing.scale.set(s, s, 1);
      }

      // Die tray grab-to-roll ready pulse
      const showDieReady = canRollRef.current && !dieAnim.active && !dieDrag.active;
      dieReadyRing.visible = showDieReady;
      if (showDieReady) {
        const ds = 1 + Math.sin(elapsed * 4.8) * 0.12;
        dieReadyRing.scale.set(ds, ds, 1);
      }

      // 3D Target Arrow Beacon (shown ONLY after the die stops when human must place their piece!)
      const mc = getMyManualMoveChoice();
      if (mc && mc.manualMoveTargetSpace !== undefined && stNow) {
        const dest = spaceToWorld(stNow.currentTrack, mc.manualMoveTargetSpace);
        targetArrowGroup.visible = true;
        targetArrowGroup.position.set(dest.x, BOARD_H, dest.z);
        const bob = Math.sin(elapsed * 5.4) * 0.22;
        arrowCone.position.y = 1.45 + bob;
        arrowShaft.position.y = 2.08 + bob;
        arrowCone.rotation.y = elapsed * 2.2;
        const ringScale = standeeDrag.inSnapZone
          ? 1.25 + Math.sin(elapsed * 12) * 0.08
          : 1 + Math.sin(elapsed * 4.5) * 0.12;
        arrowGroundRing.scale.set(ringScale, ringScale, 1);
        arrowMat.color.set(standeeDrag.inSnapZone ? '#22C55E' : '#FACC15');
        arrowMat.emissive.set(standeeDrag.inSnapZone ? '#15803D' : '#CA8A04');
        arrowRingMat.color.set(standeeDrag.inSnapZone ? '#4ADE80' : '#FDE047');
      } else {
        targetArrowGroup.visible = false;
      }

      // Position grabbed 3D Die smoothly while player shakes/drags it
      if (dieDrag.active) {
        tableDie.position.lerp(dieDrag.pos, Math.min(1, dt * 22));
      }

      // Hover lift on 3D cards & standees
      for (const item of clickableMeshes) {
        const goalY = item.mesh === hoveredMesh ? item.baseY + 0.18 : item.baseY;
        item.mesh.position.y += (goalY - item.mesh.position.y) * Math.min(1, dt * 12);
      }

      // Animate Pokémon Standees (sequential tile-by-tile hops + squash & stretch + sparks + FAINT!)
      for (const actor of standees.values()) {
        if (standeeDrag.active && standeeDrag.actor === actor) {
          const liftPos = new THREE.Vector3(
            standeeDrag.curWorld.x,
            BOARD_H + 1.15,
            standeeDrag.curWorld.z
          );
          actor.group.position.lerp(liftPos, Math.min(1, dt * 22));
          actor.group.rotation.z = Math.max(-0.32, Math.min(0.32, -standeeDrag.velX * 1.4));
          actor.group.rotation.x = Math.max(-0.32, Math.min(0.32, standeeDrag.velZ * 1.4));
          dragShadowRing.visible = true;
          dragShadowRing.position.set(actor.group.position.x, BOARD_H + 0.035, actor.group.position.z);
          continue;
        } else {
          actor.group.rotation.x *= Math.pow(0.05, dt);
          actor.group.rotation.z *= Math.pow(0.05, dt);
        }
        if (actor.hopDelay > 0) {
          actor.hopDelay = Math.max(0, actor.hopDelay - dt);
          if (actor.hopDelay === 0 && actor.waypoints.length > 0 && actor.hopT >= 1) {
            actor.startPos.copy(actor.currentPos);
            actor.targetPos.copy(actor.waypoints.shift()!);
            actor.hopT = 0;
          }
        }

        if (actor.hopT < 1) {
          actor.hopT = Math.min(1, actor.hopT + dt * 4.2);
          const ease = 1 - Math.pow(1 - actor.hopT, 2.2);
          actor.currentPos.lerpVectors(actor.startPos, actor.targetPos, ease);
          const arcY = Math.sin(actor.hopT * Math.PI) * 0.88;
          actor.group.position.set(
            actor.currentPos.x,
            actor.currentPos.y + arcY,
            actor.currentPos.z
          );
          // Stretch mid-air
          const stretchY = 1 + Math.sin(actor.hopT * Math.PI) * 0.16;
          const squashXZ = 1 / Math.sqrt(stretchY);
          actor.group.scale.set(squashXZ, stretchY, squashXZ);

          if (actor.hopT >= 1) {
            actor.squashT = 0;
            sfx.hop(actor.hopStepCount);
            actor.hopStepCount += 1;
            spawnLandingSparks(actor.targetPos, actor.finishedPlace ? '#FACC15' : '#FFFFFF', 5);
            if (actor.waypoints.length > 0) {
              actor.startPos.copy(actor.targetPos);
              actor.targetPos.copy(actor.waypoints.shift()!);
              actor.hopT = 0;
            }
          }
        } else {
          // Juicy landing squash recovery
          if (actor.squashT < 1) {
            actor.squashT = Math.min(1, actor.squashT + dt * 7);
            const sq = Math.sin(actor.squashT * Math.PI) * 0.14;
            actor.group.scale.set(1 + sq, 1 - sq, 1 + sq);
          } else {
            actor.group.scale.set(1, 1, 1);
          }
          const victoryBounce =
            actor.finishedPlace !== null ? Math.abs(Math.sin(elapsed * 5.5)) * 0.38 : 0;
          actor.group.position.set(
            actor.targetPos.x,
            actor.targetPos.y + victoryBounce,
            actor.targetPos.z
          );
        }

        // Smooth FAINT! tip-over + spinning dizzy stars
        const targetTilt = actor.tripped ? Math.PI * 0.42 : 0;
        actor.standeeMesh.rotation.x += (targetTilt - actor.standeeMesh.rotation.x) * Math.min(1, dt * 8);
        actor.dizzyGroup.visible = actor.tripped;
        if (actor.tripped) {
          actor.dizzyGroup.rotation.y = elapsed * 4.8;
        }
      }

      // Animate landing sparkles
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparksGroup.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          sparks.splice(i, 1);
          continue;
        }
        sp.vel.y -= 6.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.rotation.x += dt * 8;
        sp.mesh.rotation.y += dt * 8;
        const alpha = 1 - sp.life / sp.maxLife;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        sp.mesh.scale.setScalar(alpha);
      }

      // Animate realistic 3D Tabletop Die (gravity, restitution bounces, felt tray walls, friction & quaternion SLERP)
      if (dieAnim.active) {
        dieAnim.elapsed += dt;
        const g = 23.5;
        const floorY = TRAY_FLOOR_Y + DIE_HALF;
        const minX = TRAY_X - TRAY_W / 2 + DIE_HALF + 0.08;
        const maxX = TRAY_X + TRAY_W / 2 - DIE_HALF - 0.08;
        const minZ = TRAY_Z - TRAY_D / 2 + DIE_HALF + 0.08;
        const maxZ = TRAY_Z + TRAY_D / 2 - DIE_HALF - 0.08;

        dieAnim.vel.y -= g * dt;
        dieAnim.pos.addScaledVector(dieAnim.vel, dt);

        // Floor bounce with realistic felt restitution decay
        if (dieAnim.pos.y <= floorY) {
          dieAnim.pos.y = floorY;
          if (Math.abs(dieAnim.vel.y) > 0.75) {
            const impact = Math.min(1, Math.abs(dieAnim.vel.y) / 9.0);
            dieAnim.vel.y = -dieAnim.vel.y * 0.48;
            dieAnim.vel.x *= 0.66;
            dieAnim.vel.z *= 0.66;
            dieAnim.angVel.multiplyScalar(0.58);
            dieAnim.bounces += 1;
            sfx.dieBounce(impact);
          } else {
            dieAnim.vel.y = 0;
            dieAnim.vel.x *= Math.pow(0.08, dt);
            dieAnim.vel.z *= Math.pow(0.08, dt);
            dieAnim.angVel.multiplyScalar(Math.pow(0.12, dt));
          }
        }

        // Tray inner wooden wall rebounds (keeps die strictly inside tray!)
        if (dieAnim.pos.x < minX) {
          dieAnim.pos.x = minX;
          dieAnim.vel.x = Math.abs(dieAnim.vel.x) * 0.55;
          sfx.dieBounce(0.35);
        } else if (dieAnim.pos.x > maxX) {
          dieAnim.pos.x = maxX;
          dieAnim.vel.x = -Math.abs(dieAnim.vel.x) * 0.55;
          sfx.dieBounce(0.35);
        }
        if (dieAnim.pos.z < minZ) {
          dieAnim.pos.z = minZ;
          dieAnim.vel.z = Math.abs(dieAnim.vel.z) * 0.55;
          sfx.dieBounce(0.35);
        } else if (dieAnim.pos.z > maxZ) {
          dieAnim.pos.z = maxZ;
          dieAnim.vel.z = -Math.abs(dieAnim.vel.z) * 0.55;
          sfx.dieBounce(0.35);
        }

        tableDie.position.copy(dieAnim.pos);

        if (dieAnim.elapsed < dieAnim.settleStart) {
          const dRot = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(dieAnim.angVel.x * dt, dieAnim.angVel.y * dt, dieAnim.angVel.z * dt)
          );
          dieAnim.quat.premultiply(dRot).normalize();
          tableDie.quaternion.copy(dieAnim.quat);
          dieAnim.settleQuat.copy(dieAnim.quat);
        } else {
          const st = Math.min(1, (dieAnim.elapsed - dieAnim.settleStart) / (dieAnim.duration - dieAnim.settleStart));
          const ease = 1 - Math.pow(1 - st, 3);
          tableDie.quaternion.copy(dieAnim.settleQuat).slerp(dieAnim.targetQuat, ease);
        }

        if (dieAnim.elapsed >= dieAnim.duration) {
          dieAnim.pos.y = floorY;
          tableDie.position.copy(dieAnim.pos);
          tableDie.quaternion.copy(dieAnim.targetQuat);
          sfx.dieSettle();
          spawnLandingSparks(dieAnim.pos, '#FDE047', 8);
          dieAnim.active = false;
        }
      }

      landmarkRig?.update(elapsed, dt);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    syncSceneRef.current?.(state);
  }, [state]);

  useEffect(() => {
    applyCameraRef.current?.(cameraPreset);
  }, [cameraPreset]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full overflow-hidden select-none"
      aria-label="Alolan Athlete 3D Tabletop"
    />
  );
};
