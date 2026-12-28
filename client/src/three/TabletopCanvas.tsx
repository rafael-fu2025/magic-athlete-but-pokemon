import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  createDieFaceTexture,
  createGrassTexture,
  createIslandBoardTexture,
  createNameplateTexture,
  createStandeeTexture,
} from './textures';
import { buildIslandLandmarks, type IslandLandmarkRig } from './LandmarksBuilder';

export type CameraPreset = 'table' | 'board' | 'follow' | 'seat';

interface TabletopCanvasProps {
  state: PublicGameState | null;
  viewerId: string | null;
  cameraPreset: CameraPreset;
  onInspectRacer?: (racerId: RacerId) => void;
}

const BOARD_W = 11.4;
const BOARD_H = 0.24;
const BOARD_D = 8.55;
const BOARD_CENTER_Z = 1.1;

function spaceToWorld(trackSide: TrackSide, spaceIndex: number, stackOffset = 0, stackTotal = 1): THREE.Vector3 {
  const track = TRACKS[trackSide];
  const sp = track.spaces[spaceIndex] ?? track.spaces[0];
  const wx = sp.x * (BOARD_W * 0.45);
  const wz = BOARD_CENTER_Z + sp.z * (BOARD_D * 0.44);
  if (stackTotal <= 1) return new THREE.Vector3(wx, BOARD_H, wz);
  const angle = (stackOffset / stackTotal) * Math.PI * 2;
  const r = 0.34;
  return new THREE.Vector3(wx + Math.cos(angle) * r, BOARD_H, wz + Math.sin(angle) * r);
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
  group: THREE.Group;
  racerId: RacerId;
  standeeMesh: THREE.Mesh;
  dizzyGroup: THREE.Group;
  currentPos: THREE.Vector3;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  hopT: number;
  tripped: boolean;
  finishedPlace: 1 | 2 | null;
}

export const TabletopCanvas: React.FC<TabletopCanvasProps> = ({
  state,
  viewerId,
  cameraPreset,
  onInspectRacer,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<PublicGameState | null>(state);
  const viewerIdRef = useRef<string | null>(viewerId);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const inspectRef = useRef(onInspectRacer);
  const lastRollKeyRef = useRef<string>('');

  stateRef.current = state;
  viewerIdRef.current = viewerId;
  presetRef.current = cameraPreset;
  inspectRef.current = onInspectRacer;

  // Refs to mutable Three.js scene managers so state updates never recreate WebGL context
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
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7DD3FC');
    scene.fog = new THREE.Fog('#7DD3FC', 28, 65);

    const camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / container.clientHeight,
      0.1,
      120
    );
    camera.position.set(0, 12.8, 12.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minPolarAngle = 0.14;
    controls.minDistance = 5.5;
    controls.maxDistance = 26;
    controls.target.set(0, 0.2, 0.2);

    // 2. Tropical Sunlight & Hemisphere Lighting
    const hemi = new THREE.HemisphereLight('#FFFDF5', '#1F5C28', 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF7E0', 1.45);
    sun.position.set(10, 18, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    const d = 16;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.45);
    rimLight.position.set(-12, 9, -10);
    scene.add(rimLight);

    // 3. Expansive Lush Grass Tabletop
    const grassGeo = new THREE.PlaneGeometry(90, 90);
    const grassMat = new THREE.MeshStandardMaterial({
      map: createGrassTexture(),
      roughness: 0.92,
      metalness: 0.0,
    });
    const grass = new THREE.Mesh(grassGeo, grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // 4. Active Island Board & 3 Staged Island Boards
    const boardSideMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.55 });
    const activeBoardMat = new THREE.MeshStandardMaterial({
      map: createIslandBoardTexture('melemele'),
      roughness: 0.42,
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

    // Staged background island boards (other 3 islands sitting behind the player mats)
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
    const ringGeo = new THREE.RingGeometry(0.46, 0.62, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FDE047',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const activeRing = new THREE.Mesh(ringGeo, ringMat);
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.set(0, BOARD_H + 0.03, BOARD_CENTER_Z);
    activeRing.visible = false;
    scene.add(activeRing);

    // 5. 3D 1st/2nd/3rd Podium next to the active board (left side)
    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(-7.6, 0, 1.3);
    podiumGroup.rotation.y = 0.25;
    const podiumConfigs = [
      { x: -0.95, h: 0.9, color: '#38A1F3', label: '2' },
      { x: 0, h: 1.35, color: '#F59E0B', label: '1' },
      { x: 0.95, h: 0.65, color: '#22C55E', label: '3' },
    ];
    for (const pc of podiumConfigs) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, pc.h, 0.92),
        new THREE.MeshStandardMaterial({ color: pc.color, roughness: 0.45 })
      );
      box.position.set(pc.x, pc.h / 2, 0);
      box.castShadow = true;
      box.receiveShadow = true;
      podiumGroup.add(box);
    }
    scene.add(podiumGroup);

    // 6. 3D Gold/Silver Medal Stacks & Z-Crystal Pile (right side of board)
    const bankGroup = new THREE.Group();
    bankGroup.position.set(7.4, 0, 1.2);
    scene.add(bankGroup);

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      metalness: 0.72,
      roughness: 0.24,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      metalness: 0.75,
      roughness: 0.25,
    });
    const zCrystalMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.35,
      metalness: 0.3,
      roughness: 0.18,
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
      // Glowing Z-Crystal cluster
      const crystalGeo = new THREE.OctahedronGeometry(0.38, 0);
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(crystalGeo, zCrystalMat);
        const a = (i / 4) * Math.PI * 2;
        c.position.set(Math.cos(a) * 0.42, 0.36, 2.0 + Math.sin(a) * 0.42);
        c.rotation.set(0.2 * i, a, 0.15);
        c.castShadow = true;
        bankGroup.add(c);
      }
    };
    rebuildBank(4, 4);

    // 7. Dynamic Groups: Standees, Player Seats, Tabletop 3D Die
    const standeesGroup = new THREE.Group();
    scene.add(standeesGroup);
    const standees = new Map<string, StandeeActor>();

    const seatsGroup = new THREE.Group();
    scene.add(seatsGroup);
    const clickableMeshes: Array<{ mesh: THREE.Object3D; racerId: RacerId }> = [];

    // 3D Physical Tabletop Die
    const dieGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const dieMaterials = [3, 4, 1, 6, 2, 5].map(
      (n) => new THREE.MeshStandardMaterial({ map: createDieFaceTexture(n, '#EF4444'), roughness: 0.3 })
    );
    const tableDie = new THREE.Mesh(dieGeo, dieMaterials);
    tableDie.position.set(6.9, 0.48, 3.7);
    tableDie.castShadow = true;
    tableDie.receiveShadow = true;
    scene.add(tableDie);

    const dieAnim = {
      active: false,
      t: 1,
      startPos: new THREE.Vector3(6.9, 0.48, 3.7),
      endPos: new THREE.Vector3(6.9, 0.48, 3.7),
      targetEuler: new THREE.Euler(0, 0, 0),
    };

    const triggerDieRoll = (value: number, color: string) => {
      const mats = [3, 4, 1, 6, 2, 5].map(
        (n) => new THREE.MeshStandardMaterial({ map: createDieFaceTexture(n, color), roughness: 0.3 })
      );
      tableDie.material = mats;
      dieAnim.active = true;
      dieAnim.t = 0;
      dieAnim.startPos.set(6.2 + (Math.random() - 0.5) * 1.2, 3.2, 4.2);
      dieAnim.endPos.set(6.8 + (Math.random() - 0.5) * 0.8, 0.48, 3.5 + (Math.random() - 0.5) * 0.8);
      dieAnim.targetEuler = dieTargetRotation(value);
    };

    // Camera transition target
    const camGoalPos = new THREE.Vector3(0, 12.8, 12.6);
    const camGoalTarget = new THREE.Vector3(0, 0.2, 0.2);
    let camTransitioning = false;

    const applyCameraPreset = (preset: CameraPreset) => {
      const st = stateRef.current;
      if (preset === 'board') {
        camGoalPos.set(0, 10.6, 8.2);
        camGoalTarget.set(0, 0.2, BOARD_CENTER_Z);
      } else if (preset === 'seat') {
        camGoalPos.set(0, 7.6, -9.8);
        camGoalTarget.set(0, 0.2, -1.2);
      } else if (preset === 'follow' && st?.currentTurnRacerInstanceId) {
        const actor = standees.get(st.currentTurnRacerInstanceId);
        if (actor) {
          camGoalTarget.copy(actor.targetPos).add(new THREE.Vector3(0, 0.6, 0));
          camGoalPos.copy(actor.targetPos).add(new THREE.Vector3(0, 5.4, 5.4));
        }
      } else {
        // 'table'
        camGoalPos.set(0, 13.4, 13.4);
        camGoalTarget.set(0, 0.2, -0.3);
      }
      camTransitioning = true;
    };
    applyCameraRef.current = applyCameraPreset;

    // 8. Sync Function: updates boards, standees, seats, cards, medals, and dice from PublicGameState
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

      // Arrange other 3 staged island boards neatly behind the player mats
      const otherSides = ALL_TRACK_SIDES.filter((s) => s !== currentTrack);
      for (const side of ALL_TRACK_SIDES) {
        const m = stagedBoardMeshes[side];
        const idx = otherSides.indexOf(side);
        if (idx === -1) {
          m.visible = false;
        } else {
          m.visible = true;
          m.position.set((idx - 1) * 6.4, 0.08, -8.4);
          m.rotation.y = (idx - 1) * -0.08;
        }
      }

      if (!st) return;

      rebuildBank(st.goldStack.length, st.silverStack.length);

      // Trigger 3D die tumble if a new roll happened
      if (st.lastDieRoll) {
        const rollKey = `${st.raceNumber}:${st.lastDieRoll.racerInstanceId}:${st.lastDieRoll.value}:${st.log.length}`;
        if (rollKey !== lastRollKeyRef.current) {
          lastRollKeyRef.current = rollKey;
          const roller = st.players.find((p) => p.id === st.lastDieRoll!.playerId);
          triggerDieRoll(st.lastDieRoll.value, roller?.color ?? '#EF4444');
        }
      }

      // Rebuild player seats & 3D tabletop cards along the back rim
      while (seatsGroup.children.length > 0) seatsGroup.remove(seatsGroup.children[0]);
      clickableMeshes.length = 0;

      const cardGeo = new THREE.BoxGeometry(1.15, 0.03, 1.58);
      const cardBackMat = new THREE.MeshStandardMaterial({
        map: createCardBackTexture(),
        roughness: 0.4,
      });
      const cardEdgeMat = new THREE.MeshStandardMaterial({ color: '#0F172A' });

      const activeTurnPlayerId = st.turnOrder[st.currentTurnPlayerIndex];
      const pCount = Math.max(1, st.players.length);

      st.players.forEach((p, idx) => {
        const spread = Math.min(16, pCount * 3.4);
        const x = pCount === 1 ? 0 : -spread / 2 + (idx / (pCount - 1)) * spread;
        const z = -4.65;

        const seat = new THREE.Group();
        seat.position.set(x, 0, z);

        // Nameplate flat on table
        const plateMat = new THREE.MeshStandardMaterial({
          map: createNameplateTexture(p.name, p.color, p.points, p.id === activeTurnPlayerId),
          roughness: 0.4,
        });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), plateMat);
        plate.rotation.x = -Math.PI / 2;
        plate.position.set(0, 0.02, 0.15);
        seat.add(plate);

        // Remaining hand cards fanned face-down (starburst backs)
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
          cardMesh.position.set((hIdx - (handCount - 1) / 2) * 0.62, 0.02 + hIdx * 0.012, -0.82);
          cardMesh.rotation.y = (hIdx - (handCount - 1) / 2) * -0.06;
          cardMesh.castShadow = true;
          seat.add(cardMesh);
        }

        // Active racer face-up card in front of player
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
          faceCard.position.set(0, 0.03, 1.38);
          faceCard.castShadow = true;
          seat.add(faceCard);
          clickableMeshes.push({ mesh: faceCard, racerId: myActive.racerId });
        }

        // Earned medals & Z-Crystals next to seat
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

      // Group active racers by space for neat non-overlapping offsets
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
          desiredPos = new THREE.Vector3(-7.6, 1.35, 1.3);
        } else if (r.finishedPlace === 2) {
          desiredPos = new THREE.Vector3(-8.52, 0.9, 1.54);
        } else {
          const stack = bySpace.get(r.position) ?? [r.instanceId];
          desiredPos = spaceToWorld(currentTrack, r.position, stack.indexOf(r.instanceId), stack.length);
        }

        let actor = standees.get(r.instanceId);
        if (!actor || actor.racerId !== r.racerId) {
          if (actor) standeesGroup.remove(actor.group);

          const group = new THREE.Group();

          // Colored 3D base token
          const baseMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.48, 0.16, 24),
            new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.35, metalness: 0.15 })
          );
          baseMesh.position.y = 0.08;
          baseMesh.castShadow = true;
          baseMesh.receiveShadow = true;
          group.add(baseMesh);

          // Upright Pokémon Standee
          const standeeMat = new THREE.MeshStandardMaterial({
            map: createStandeeTexture(r.racerId, pColor),
            transparent: true,
            alphaTest: 0.2,
            side: THREE.DoubleSide,
            roughness: 0.3,
          });
          const standeeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), standeeMat);
          standeeMesh.position.y = 0.72;
          standeeMesh.castShadow = true;
          group.add(standeeMesh);

          // Spinning dizzy stars when FAINTED
          const dizzyGroup = new THREE.Group();
          dizzyGroup.position.y = 1.42;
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
            group,
            racerId: r.racerId,
            standeeMesh,
            dizzyGroup,
            currentPos: desiredPos.clone(),
            startPos: desiredPos.clone(),
            targetPos: desiredPos.clone(),
            hopT: 1,
            tripped: r.tripped,
            finishedPlace: r.finishedPlace,
          };
          standees.set(r.instanceId, actor);
        } else {
          if (actor.targetPos.distanceTo(desiredPos) > 0.05) {
            actor.startPos.copy(actor.currentPos);
            actor.targetPos.copy(desiredPos);
            actor.hopT = 0;
          }
          actor.tripped = r.tripped;
          actor.finishedPlace = r.finishedPlace;
        }

        clickableMeshes.push({ mesh: actor.standeeMesh, racerId: r.racerId });
      }

      // Active racer highlight ring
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

      if (presetRef.current === 'follow') {
        applyCameraPreset('follow');
      }
    };
    syncSceneRef.current = syncScene;
    syncScene(stateRef.current);

    // 9. Raycasting for 3D Card & Standee Inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      camTransitioning = false; // User took manual camera control
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = clickableMeshes.map((c) => c.mesh);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const entry = clickableMeshes.find((c) => c.mesh === hitObj);
        if (entry) inspectRef.current?.(entry.racerId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes.map((c) => c.mesh), false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // 10. Resize Observer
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

      // Smooth camera preset lerp
      if (camTransitioning) {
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

      // Active tile pulse
      if (activeRing.visible) {
        const s = 1 + Math.sin(elapsed * 5.2) * 0.1;
        activeRing.scale.set(s, s, 1);
      }

      // Animate Pokémon Standees (hop arcs, FAINT! tilt, dizzy stars, victory bounce)
      for (const actor of standees.values()) {
        if (actor.hopT < 1) {
          actor.hopT = Math.min(1, actor.hopT + dt * 2.4);
          const ease = 1 - Math.pow(1 - actor.hopT, 3);
          actor.currentPos.lerpVectors(actor.startPos, actor.targetPos, ease);
          const arcY = Math.sin(actor.hopT * Math.PI) * 1.15;
          actor.group.position.set(
            actor.currentPos.x,
            actor.currentPos.y + arcY,
            actor.currentPos.z
          );
        } else {
          const victoryBounce =
            actor.finishedPlace !== null ? Math.abs(Math.sin(elapsed * 5.5)) * 0.35 : 0;
          actor.group.position.set(
            actor.targetPos.x,
            actor.targetPos.y + victoryBounce,
            actor.targetPos.z
          );
        }

        // Smooth FAINT! tip-over
        const targetTilt = actor.tripped ? Math.PI * 0.42 : 0;
        actor.standeeMesh.rotation.x += (targetTilt - actor.standeeMesh.rotation.x) * Math.min(1, dt * 8);
        actor.dizzyGroup.visible = actor.tripped;
        if (actor.tripped) {
          actor.dizzyGroup.rotation.y = elapsed * 4.5;
        }
      }

      // Animate 3D Tabletop Die tumble
      if (dieAnim.active) {
        dieAnim.t = Math.min(1, dieAnim.t + dt * 1.25);
        const t = dieAnim.t;
        const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t) * 2.2;
        tableDie.position.lerpVectors(dieAnim.startPos, dieAnim.endPos, t);
        tableDie.position.y = dieAnim.endPos.y + bounce;
        if (t < 0.85) {
          tableDie.rotation.x += dt * 14;
          tableDie.rotation.y += dt * 11;
          tableDie.rotation.z += dt * 9;
        } else {
          tableDie.rotation.x += (dieAnim.targetEuler.x - tableDie.rotation.x) * 0.35;
          tableDie.rotation.y += (dieAnim.targetEuler.y - tableDie.rotation.y) * 0.35;
          tableDie.rotation.z += (dieAnim.targetEuler.z - tableDie.rotation.z) * 0.35;
        }
        if (t >= 1) {
          tableDie.rotation.copy(dieAnim.targetEuler);
          tableDie.position.copy(dieAnim.endPos);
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
