import * as THREE from 'three';
import {
  type HalteCheckpoint,
  ROAD_HALF_WIDTH,
  type TrackSample,
} from './busPhysics';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface DrivingWorldRig {
  readonly keyLight: THREE.DirectionalLight;
  setThemeMode: (isDark: boolean) => void;
  updateWorld: (busX: number, busZ: number, activeCheckpointIdx: number, elapsed: number) => void;
  dispose: () => void;
}

function buildRoadRibbonGeometry(samples: readonly TrackSample[], halfWidth: number): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  let accumDist = 0;
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    if (i > 0) {
      const prev = samples[(i - 1) % n];
      accumDist += Math.hypot(s.x - prev.x, s.z - prev.z);
    }

    const lx = s.x - s.nx * halfWidth;
    const lz = s.z - s.nz * halfWidth;
    const rx = s.x + s.nx * halfWidth;
    const rz = s.z + s.nz * halfWidth;

    const vIdx = i * 2;
    positions[vIdx * 3] = lx;
    positions[vIdx * 3 + 1] = 0.018;
    positions[vIdx * 3 + 2] = lz;

    positions[(vIdx + 1) * 3] = rx;
    positions[(vIdx + 1) * 3 + 1] = 0.018;
    positions[(vIdx + 1) * 3 + 2] = rz;

    const vCoord = accumDist / 14;
    uvs[vIdx * 2] = 0;
    uvs[vIdx * 2 + 1] = vCoord;
    uvs[(vIdx + 1) * 2] = 1;
    uvs[(vIdx + 1) * 2 + 1] = vCoord;

    if (i < n) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildDrivingWorld(
  scene: THREE.Scene,
  samples: readonly TrackSample[],
  checkpoints: readonly HalteCheckpoint[],
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): DrivingWorldRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Warm/Cool 3-Point Outdoor Lighting Rig ---
  const hemiLight = new THREE.HemisphereLight(0xcbe4ff, 0x2e332c, 0.85);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff2dc, 1.9);
  keyLight.position.set(35, 55, 28);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 140;
  const shadowSpan = 38;
  keyLight.shadow.camera.left = -shadowSpan;
  keyLight.shadow.camera.right = shadowSpan;
  keyLight.shadow.camera.top = shadowSpan;
  keyLight.shadow.camera.bottom = -shadowSpan;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xa3c9ff, 0.45);
  rimLight.position.set(-40, 28, -35);
  scene.add(rimLight);

  // --- 2. Extended Open Scenic Ground (680m x 680m, no boxed indoor walls) ---
  const groundGeo = track(new THREE.PlaneGeometry(680, 680));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.groundGridMap,
      roughness: 0.95,
      metalness: 0.02,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // --- 3. Raised Concrete Road Bed + Asphalt Highway Ribbon ---
  const curbGeo = track(buildRoadRibbonGeometry(samples, ROAD_HALF_WIDTH + 0.9));
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.88,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  );
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.position.y = -0.006;
  curbMesh.receiveShadow = true;
  scene.add(curbMesh);

  const roadGeo = track(buildRoadRibbonGeometry(samples, ROAD_HALF_WIDTH));
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughness: 0.84,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // --- 4. Terminal Induk Canopy Shelter at Checkpoint 0 ---
  const cp0 = checkpoints[0];
  if (cp0) {
    const terminalGroup = new THREE.Group();
    const angle = Math.atan2(cp0.tx, cp0.tz);
    terminalGroup.position.set(cp0.x, 0, cp0.z);
    terminalGroup.rotation.y = angle;
    scene.add(terminalGroup);

    const shelterMat = track(
      new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.65, roughness: 0.35 }),
    );
    const canopyMat = track(
      new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.35, roughness: 0.3 }),
    );

    const platform = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.22, 16)), shelterMat);
    platform.position.set(ROAD_HALF_WIDTH + 2.2, 0.11, 0);
    platform.receiveShadow = true;
    terminalGroup.add(platform);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(5.0, 0.24, 15.6)), canopyMat);
    roof.position.set(ROAD_HALF_WIDTH + 1.4, 4.4, 0);
    roof.castShadow = true;
    terminalGroup.add(roof);

    const pillarGeo = track(new THREE.CylinderGeometry(0.14, 0.16, 4.3, 12));
    for (const pz of [-6.0, 0, 6.0]) {
      const pillar = new THREE.Mesh(pillarGeo, shelterMat);
      pillar.position.set(ROAD_HALF_WIDTH + 2.9, 2.15, pz);
      pillar.castShadow = true;
      terminalGroup.add(pillar);
    }
  }

  // --- 5. Interactive Halte Checkpoint Gates ---
  const checkpointRings: THREE.Mesh[] = [];
  const checkpointBeacons: THREE.Mesh[] = [];
  const ringGeo = track(new THREE.RingGeometry(3.2, 3.85, 36));
  ringGeo.rotateX(-Math.PI / 2);
  const beaconGeo = track(new THREE.BoxGeometry(0.55, 3.4, 0.55));
  const beaconCapGeo = track(new THREE.BoxGeometry(1.1, 0.55, 0.4));

  for (const cp of checkpoints) {
    const cpAngle = Math.atan2(cp.tx, cp.tz);
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cp.x, 0, cp.z);
    cpGroup.rotation.y = cpAngle;
    scene.add(cpGroup);

    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.045;
    cpGroup.add(ring);
    checkpointRings.push(ring);

    const pylonMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x18181c,
        metalness: 0.6,
        roughness: 0.35,
      }),
    );
    const pylon = new THREE.Mesh(beaconGeo, pylonMat);
    pylon.position.set(ROAD_HALF_WIDTH + 1.4, 1.7, 0);
    pylon.castShadow = true;
    cpGroup.add(pylon);

    const capMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );
    const cap = new THREE.Mesh(beaconCapGeo, capMat);
    cap.position.set(ROAD_HALF_WIDTH + 1.4, 3.55, 0);
    cpGroup.add(cap);
    checkpointBeacons.push(cap);
  }

  // --- 6. Scenic City Buildings & Architectural Blocks ---
  const bldgBodyMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.buildingFacadeMap,
      roughness: 0.72,
      metalness: 0.15,
    }),
  );
  const bldgRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );

  const buildingSpecs: ReadonlyArray<{ x: number; z: number; w: number; h: number; d: number }> = [
    { x: -26, z: 24, w: 14, h: 24, d: 16 },
    { x: -28, z: 58, w: 16, h: 34, d: 18 },
    { x: -22, z: -12, w: 13, h: 18, d: 14 },
    { x: 26, z: 28, w: 12, h: 22, d: 14 },
    { x: 32, z: 66, w: 15, h: 30, d: 15 },
    { x: 56, z: 62, w: 16, h: 26, d: 16 },
    { x: 36, z: -28, w: 14, h: 28, d: 14 },
    { x: 32, z: -64, w: 16, h: 20, d: 16 },
    { x: -38, z: -80, w: 18, h: 32, d: 18 },
    { x: 142, z: 32, w: 16, h: 26, d: 20 },
    { x: 138, z: -38, w: 15, h: 22, d: 18 },
    { x: 82, z: -136, w: 18, h: 30, d: 16 },
  ];

  for (const b of buildingSpecs) {
    const bGeo = track(new THREE.BoxGeometry(b.w, b.h, b.d));
    const bMesh = new THREE.Mesh(bGeo, [
      bldgBodyMat,
      bldgBodyMat,
      bldgRoofMat,
      bldgRoofMat,
      bldgBodyMat,
      bldgBodyMat,
    ]);
    bMesh.position.set(b.x, b.h * 0.5, b.z);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    scene.add(bMesh);
  }

  // --- 7. Multi-Part Instanced Trees (Trunk + 2-Tier Foliage Crowns with ±15% scale & tint) ---
  const treeCandidates: Array<{ x: number; z: number; scale: number; rot: number }> = [];
  for (let i = 0; i < samples.length; i += 8) {
    const s = samples[i];
    for (const side of [-1, 1]) {
      const offset = ROAD_HALF_WIDTH + 6.5 + ((i * 13) % 7);
      const tx = s.x + s.nx * offset * side;
      const tz = s.z + s.nz * offset * side;
      // Avoid clipping buildings or road center
      let tooCloseToRoad = false;
      for (let j = 0; j < samples.length; j += 6) {
        if (Math.hypot(tx - samples[j].x, tz - samples[j].z) < ROAD_HALF_WIDTH + 3.2) {
          tooCloseToRoad = true;
          break;
        }
      }
      if (!tooCloseToRoad) {
        treeCandidates.push({
          x: tx,
          z: tz,
          scale: 0.85 + ((i * 19 + (side > 0 ? 3 : 7)) % 31) * 0.01, // 0.85 .. 1.15
          rot: (i * 0.7) % (Math.PI * 2),
        });
      }
    }
  }

  const treeCount = treeCandidates.length;
  if (treeCount > 0) {
    const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 8));
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = track(
      new THREE.MeshStandardMaterial({ color: 0x4b3628, roughness: 0.92, metalness: 0.02 }),
    );
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;

    const crownLowerGeo = track(new THREE.ConeGeometry(1.75, 3.1, 8));
    crownLowerGeo.translate(0, 3.3, 0);
    const crownUpperGeo = track(new THREE.ConeGeometry(1.25, 2.5, 8));
    crownUpperGeo.translate(0, 4.9, 0);
    const foliageMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 }),
    );
    const crownLowerInst = new THREE.InstancedMesh(crownLowerGeo, foliageMat, treeCount);
    const crownUpperInst = new THREE.InstancedMesh(crownUpperGeo, foliageMat, treeCount);
    crownLowerInst.castShadow = true;
    crownUpperInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const tc = treeCandidates[i];
      dummy.position.set(tc.x, 0, tc.z);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.scale.setScalar(tc.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      crownLowerInst.setMatrixAt(i, dummy.matrix);
      crownUpperInst.setMatrixAt(i, dummy.matrix);

      const shade = 0.72 + ((i * 23) % 28) * 0.01;
      tint.setRGB(0.11 * shade, 0.34 * shade, 0.19 * shade);
      crownLowerInst.setColorAt(i, tint);
      tint.setRGB(0.14 * shade, 0.42 * shade, 0.23 * shade);
      crownUpperInst.setColorAt(i, tint);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    crownLowerInst.instanceMatrix.needsUpdate = true;
    crownUpperInst.instanceMatrix.needsUpdate = true;
    if (crownLowerInst.instanceColor) crownLowerInst.instanceColor.needsUpdate = true;
    if (crownUpperInst.instanceColor) crownUpperInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownLowerInst.computeBoundingSphere();
    crownUpperInst.computeBoundingSphere();

    scene.add(trunkInst);
    scene.add(crownLowerInst);
    scene.add(crownUpperInst);
  }

  // --- 8. Instanced Highway Streetlights + Curve Delineator Posts ---
  const lampIndices: number[] = [];
  for (let i = 0; i < samples.length; i += 15) {
    lampIndices.push(i);
  }
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8));
  lampPoleGeo.translate(0, 3.1, 0);
  const lampArmGeo = track(new THREE.BoxGeometry(1.6, 0.08, 0.12));
  lampArmGeo.translate(-0.7, 6.1, 0);
  const lampBulbGeo = track(new THREE.BoxGeometry(0.55, 0.1, 0.26));
  lampBulbGeo.translate(-1.3, 6.0, 0);

  const poleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.78, roughness: 0.3 }),
  );
  const bulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );

  const poleInst = new THREE.InstancedMesh(lampPoleGeo, poleMat, lampIndices.length);
  const armInst = new THREE.InstancedMesh(lampArmGeo, poleMat, lampIndices.length);
  const bulbInst = new THREE.InstancedMesh(lampBulbGeo, bulbMat, lampIndices.length);
  const lampDummy = new THREE.Object3D();

  for (let idx = 0; idx < lampIndices.length; idx++) {
    const s = samples[lampIndices[idx]];
    const side = 1;
    lampDummy.position.set(
      s.x + s.nx * (ROAD_HALF_WIDTH + 1.15) * side,
      0,
      s.z + s.nz * (ROAD_HALF_WIDTH + 1.15) * side,
    );
    lampDummy.rotation.set(0, Math.atan2(s.tx, s.tz), 0);
    lampDummy.scale.setScalar(1);
    lampDummy.updateMatrix();
    poleInst.setMatrixAt(idx, lampDummy.matrix);
    armInst.setMatrixAt(idx, lampDummy.matrix);
    bulbInst.setMatrixAt(idx, lampDummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  armInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  scene.add(poleInst);
  scene.add(armInst);
  scene.add(bulbInst);

  // --- Theme Switching (Daylight vs Obsidian Night Highway) ---
  const setThemeMode = (isDark: boolean): void => {
    if (isDark) {
      const nightBg = new THREE.Color(0x09090d);
      scene.background = nightBg;
      scene.fog = new THREE.FogExp2(0x09090d, 0.0068);
      hemiLight.color.setHex(0x64748b);
      hemiLight.groundColor.setHex(0x18181b);
      hemiLight.intensity = 0.72;
      keyLight.color.setHex(0xdbeafe);
      keyLight.intensity = 1.15;
      rimLight.intensity = 0.6;
      bulbMat.emissiveIntensity = 2.6;
    } else {
      const dayBg = new THREE.Color(0xd8e3ec);
      scene.background = dayBg;
      scene.fog = new THREE.FogExp2(0xd8e3ec, 0.0046);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x3f473a);
      hemiLight.intensity = 0.95;
      keyLight.color.setHex(0xfff1d6);
      keyLight.intensity = 2.0;
      rimLight.intensity = 0.4;
      bulbMat.emissiveIntensity = 0.25;
    }
  };

  setThemeMode(true);

  const updateWorld = (
    busX: number,
    busZ: number,
    activeCheckpointIdx: number,
    elapsed: number,
  ): void => {
    // Keep directional shadow frustum centered around the moving bus
    keyLight.position.set(busX + 35, 55, busZ + 28);
    keyLight.target.position.set(busX, 0, busZ);
    keyLight.target.updateMatrixWorld();

    for (let i = 0; i < checkpointRings.length; i++) {
      const isTarget = i === activeCheckpointIdx;
      const ring = checkpointRings[i];
      const beacon = checkpointBeacons[i];
      const ringMat = ring.material as THREE.MeshBasicMaterial;
      const beaconMat = beacon.material as THREE.MeshStandardMaterial;

      if (isTarget) {
        const pulseScale = 1 + Math.sin(elapsed * 4.5) * 0.08;
        ring.scale.set(pulseScale, pulseScale, 1);
        ringMat.color.setHex(0x10b981);
        ringMat.opacity = 0.88;
        beaconMat.color.setHex(0x10b981);
        beaconMat.emissive.setHex(0x10b981);
        beaconMat.emissiveIntensity = 1.8;
      } else {
        ring.scale.set(0.85, 0.85, 1);
        ringMat.color.setHex(0x71717a);
        ringMat.opacity = 0.28;
        beaconMat.color.setHex(0x52525b);
        beaconMat.emissive.setHex(0x27272a);
        beaconMat.emissiveIntensity = 0.35;
      }
    }
  };

  return {
    keyLight,
    setThemeMode,
    updateWorld,
    dispose: (): void => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
