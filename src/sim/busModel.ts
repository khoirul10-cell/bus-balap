import * as THREE from 'three';
import { BUS_LENGTH, BUS_WIDTH, WHEEL_RADIUS } from './busPhysics';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface RealisticBusRig {
  readonly rootGroup: THREE.Group; // Positioned at (x, 0, z), rotated around Y by heading
  readonly suspensionGroup: THREE.Group; // Tilts with pitch/roll
  readonly frontLeftSteer: THREE.Group;
  readonly frontRightSteer: THREE.Group;
  readonly wheelSpinGroups: readonly THREE.Group[];
  readonly brakeLightMaterial: THREE.MeshStandardMaterial;
  readonly reverseLightMaterial: THREE.MeshStandardMaterial;
  readonly headlightBeams: readonly THREE.SpotLight[];
  setHeadlightIntensity: (nightMode: boolean) => void;
  dispose: () => void;
}

function createWheelAssembly(
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  discMat: THREE.Material,
  isDualRear: boolean,
): { wheelGroup: THREE.Group; spinGroup: THREE.Group } {
  const wheelGroup = new THREE.Group();
  const spinGroup = new THREE.Group();
  wheelGroup.add(spinGroup);

  const tireWidth = isDualRear ? 0.42 : 0.3;
  const rOuter = WHEEL_RADIUS; // 0.52m
  const rRim = 0.31;

  // LatheGeometry tire profile for authentic rounded shoulder & sidewall bulge
  const halfW = tireWidth * 0.5;
  const pts = [
    new THREE.Vector2(rRim, -halfW * 0.85),
    new THREE.Vector2(rOuter * 0.94, -halfW),
    new THREE.Vector2(rOuter, -halfW * 0.65),
    new THREE.Vector2(rOuter, halfW * 0.65),
    new THREE.Vector2(rOuter * 0.94, halfW),
    new THREE.Vector2(rRim, halfW * 0.85),
    new THREE.Vector2(rRim, -halfW * 0.85),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 28);
  tireGeo.rotateZ(Math.PI / 2); // Align axle along X-axis
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  spinGroup.add(tireMesh);

  // Recessed alloy dish rim
  const rimBarrelGeo = new THREE.CylinderGeometry(rRim, rRim, tireWidth * 0.76, 24);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(rimBarrelGeo, rimMat);
  spinGroup.add(rimBarrel);

  // Brake disc inside rim
  const discGeo = new THREE.CylinderGeometry(0.22, 0.22, tireWidth * 0.4, 18);
  discGeo.rotateZ(Math.PI / 2);
  const discMesh = new THREE.Mesh(discGeo, discMat);
  spinGroup.add(discMesh);

  // Center axle hub & 8 lug bolts (placed on both outer faces for symmetric assembly)
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.13, tireWidth * 0.84, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, hubMat);
  spinGroup.add(hubMesh);

  const spokeGeo = new THREE.BoxGeometry(tireWidth * 0.8, 0.045, 0.52);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 4;
    spinGroup.add(spoke);
  }

  return { wheelGroup, spinGroup };
}

export function createRealisticBusModel(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): RealisticBusRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const rootGroup = new THREE.Group();
  const suspensionGroup = new THREE.Group();
  rootGroup.add(suspensionGroup);

  // --- Materials (Varied roughness/metalness >= 0.25 between adjacent parts) ---
  const coachPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16171c,
      metalness: 0.48,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    }),
  );

  const liveryPanelMat = track(
    new THREE.MeshPhysicalMaterial({
      map: textures.liverySideMap,
      metalness: 0.32,
      roughness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
  );

  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b0b0e,
      metalness: 0.25,
      roughness: 0.78,
    }),
  );

  const chromeTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.4,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e1418,
      metalness: 0.1,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.35,
      thickness: 0.2,
      ior: 1.52,
      transparent: true,
      opacity: isSoftwareGl ? 0.62 : 0.78,
      depthWrite: false,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x17181b,
      metalness: 0.04,
      roughness: 0.88,
    }),
  );

  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      metalness: 0.88,
      roughness: 0.2,
      envMapIntensity: 1.3,
    }),
  );

  const hubMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x27272a,
      metalness: 0.75,
      roughness: 0.35,
    }),
  );

  const discMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x52525b,
      metalness: 0.85,
      roughness: 0.38,
    }),
  );

  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x27272e,
      metalness: 0.08,
      roughness: 0.82,
    }),
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b3f4a,
      metalness: 0.05,
      roughness: 0.86,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xfff3d1,
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.1,
    }),
  );

  const drlMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfafafa,
      emissive: 0xe4e4e7,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    }),
  );

  const brakeLightMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const reverseLightMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      emissive: 0xfafafa,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    }),
  );

  const amberMarkerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    }),
  );

  const ledSignMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.destinationLedMap,
      emissiveMap: textures.destinationLedMap,
      emissive: 0xffffff,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    }),
  );

  const plateMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.licensePlateMap,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );

  const acUnitMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      metalness: 0.22,
      roughness: 0.45,
    }),
  );

  const cameraAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );

  // --- 1. Soft Grounded Contact Shadow (sits just above asphalt y = 0.024) ---
  const contactShadowGeo = track(new THREE.PlaneGeometry(BUS_WIDTH * 1.48, BUS_LENGTH * 1.18));
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.position.y = 0.026;
  contactShadow.renderOrder = 1;
  rootGroup.add(contactShadow);

  // --- 2. Chassis Undercarriage & Lower Skirts (inside suspensionGroup) ---
  const underbodyGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.16, 0.22, BUS_LENGTH - 0.5));
  const underbodyMesh = new THREE.Mesh(underbodyGeo, chassisMat);
  underbodyMesh.position.set(0, 0.5, 0);
  underbodyMesh.castShadow = true;
  suspensionGroup.add(underbodyMesh);

  // Front & Rear Heavy Molded Bumpers
  const frontBumperGeo = track(new THREE.BoxGeometry(BUS_WIDTH + 0.02, 0.48, 0.38));
  const frontBumper = new THREE.Mesh(frontBumperGeo, coachPaintMat);
  frontBumper.position.set(0, 0.62, BUS_LENGTH * 0.5 - 0.14);
  frontBumper.castShadow = true;
  suspensionGroup.add(frontBumper);

  const rearBumperGeo = track(new THREE.BoxGeometry(BUS_WIDTH + 0.02, 0.48, 0.36));
  const rearBumper = new THREE.Mesh(rearBumperGeo, coachPaintMat);
  rearBumper.position.set(0, 0.64, -BUS_LENGTH * 0.5 + 0.14);
  rearBumper.castShadow = true;
  suspensionGroup.add(rearBumper);

  // --- 3. Sculpted Aerodynamic Coach Lower Body + Roof Shell (ExtrudeGeometry) ---
  // Side silhouette: 2D X maps to +Z (front), 2D Y maps to +Y (up)
  const halfLen = BUS_LENGTH * 0.5; // 4.4
  const lowerHullShape = new THREE.Shape();
  lowerHullShape.moveTo(-halfLen + 0.1, 0.62);
  lowerHullShape.lineTo(halfLen - 0.15, 0.62);
  lowerHullShape.quadraticCurveTo(halfLen + 0.08, 0.85, halfLen - 0.02, 1.48);
  lowerHullShape.lineTo(-halfLen + 0.06, 1.52);
  lowerHullShape.quadraticCurveTo(-halfLen - 0.02, 1.0, -halfLen + 0.1, 0.62);

  const bodyExtrudeWidth = BUS_WIDTH - 0.16;
  const lowerHullGeo = track(
    new THREE.ExtrudeGeometry(lowerHullShape, {
      depth: bodyExtrudeWidth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
    }),
  );
  lowerHullGeo.translate(0, 0, -bodyExtrudeWidth * 0.5);
  lowerHullGeo.rotateY(-Math.PI / 2);
  const lowerHullMesh = new THREE.Mesh(lowerHullGeo, coachPaintMat);
  lowerHullMesh.castShadow = true;
  lowerHullMesh.receiveShadow = true;
  suspensionGroup.add(lowerHullMesh);

  // Side Livery Accent Panels (Left & Right)
  const sidePanelGeo = track(new THREE.PlaneGeometry(BUS_LENGTH - 1.1, 0.92));
  const leftLivery = new THREE.Mesh(sidePanelGeo, liveryPanelMat);
  leftLivery.rotation.y = Math.PI / 2;
  leftLivery.position.set(BUS_WIDTH * 0.5 + 0.005, 1.04, -0.08);
  suspensionGroup.add(leftLivery);

  const rightLivery = new THREE.Mesh(sidePanelGeo, liveryPanelMat);
  rightLivery.rotation.y = -Math.PI / 2;
  rightLivery.position.set(-BUS_WIDTH * 0.5 - 0.005, 1.04, -0.08);
  suspensionGroup.add(rightLivery);

  // Upper Crown Roof Cap + Rear Engine Cowl Pillars
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-halfLen + 0.08, 2.86);
  roofShape.lineTo(halfLen - 0.55, 2.86);
  roofShape.quadraticCurveTo(halfLen - 0.2, 2.86, halfLen - 0.14, 2.66);
  roofShape.quadraticCurveTo(halfLen - 0.35, 3.16, halfLen - 1.1, 3.2);
  roofShape.lineTo(-halfLen + 0.55, 3.2);
  roofShape.quadraticCurveTo(-halfLen + 0.1, 3.18, -halfLen + 0.08, 2.86);

  const roofGeo = track(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: bodyExtrudeWidth - 0.04,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 3,
    }),
  );
  roofGeo.translate(0, 0, -(bodyExtrudeWidth - 0.04) * 0.5);
  roofGeo.rotateY(-Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, coachPaintMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  suspensionGroup.add(roofMesh);

  // Structural Rear Pillar & A-Pillars
  const rearPillarGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.04, 1.48, 0.65));
  const rearPillar = new THREE.Mesh(rearPillarGeo, coachPaintMat);
  rearPillar.position.set(0, 2.22, -halfLen + 0.36);
  rearPillar.castShadow = true;
  suspensionGroup.add(rearPillar);

  // SHD Double-Glass Front Dividing Band & Chrome Beltline
  const shdBandGeo = track(new THREE.BoxGeometry(BUS_WIDTH + 0.01, 0.16, 0.18));
  const shdBand = new THREE.Mesh(shdBandGeo, coachPaintMat);
  shdBand.position.set(0, 2.24, halfLen - 0.12);
  suspensionGroup.add(shdBand);

  const chromeBeltGeo = track(new THREE.BoxGeometry(BUS_WIDTH + 0.03, 0.045, BUS_LENGTH - 0.3));
  const chromeBelt = new THREE.Mesh(chromeBeltGeo, chromeTrimMat);
  chromeBelt.position.set(0, 1.5, 0);
  suspensionGroup.add(chromeBelt);

  // Side Window Mullions (6 crisp black structural pillars on each side)
  const mullionGeo = track(new THREE.BoxGeometry(0.05, 1.38, 0.11));
  for (let i = 0; i < 6; i++) {
    const zPos = -2.85 + i * 1.24;
    const mL = new THREE.Mesh(mullionGeo, chassisMat);
    mL.position.set(BUS_WIDTH * 0.5 - 0.02, 2.18, zPos);
    suspensionGroup.add(mL);
    const mR = new THREE.Mesh(mullionGeo, chassisMat);
    mR.position.set(-BUS_WIDTH * 0.5 + 0.02, 2.18, zPos);
    suspensionGroup.add(mR);
  }

  // --- 4. Detailed Interior Cabin (Floor, Dashboard, Steering Wheel, Driver + Passenger Seats) ---
  const cabinFloorGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.25, 0.08, BUS_LENGTH - 0.9));
  const cabinFloor = new THREE.Mesh(cabinFloorGeo, interiorMat);
  cabinFloor.position.set(0, 1.48, -0.05);
  suspensionGroup.add(cabinFloor);

  // Dashboard Console + Glowing Instrument Gauge Cluster (RHD at x = -0.68)
  const dashGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.32, 0.32, 0.55));
  const dashMesh = new THREE.Mesh(dashGeo, chassisMat);
  dashMesh.position.set(0, 1.66, halfLen - 0.65);
  suspensionGroup.add(dashMesh);

  const gaugeScreenGeo = track(new THREE.PlaneGeometry(0.42, 0.14));
  const gaugeScreenMat = track(
    new THREE.MeshBasicMaterial({ color: 0x10b981 }),
  );
  const gaugeScreen = new THREE.Mesh(gaugeScreenGeo, gaugeScreenMat);
  gaugeScreen.rotation.x = -0.35;
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.position.set(-0.68, 1.84, halfLen - 0.68);
  suspensionGroup.add(gaugeScreen);

  const steeringWheelGeo = track(new THREE.TorusGeometry(0.19, 0.026, 10, 20));
  const steeringWheel = new THREE.Mesh(steeringWheelGeo, chassisMat);
  steeringWheel.rotation.x = Math.PI * 0.32;
  steeringWheel.position.set(-0.68, 1.88, halfLen - 0.85);
  suspensionGroup.add(steeringWheel);

  // Passenger Seat Rows via InstancedMesh (14 seats)
  const seatBackGeo = track(new THREE.BoxGeometry(0.42, 0.68, 0.14));
  const seatInstanced = new THREE.InstancedMesh(seatBackGeo, seatMat, 14);
  const seatDummy = new THREE.Object3D();
  let sIdx = 0;
  for (let row = 0; row < 7; row++) {
    const sz = 2.1 - row * 0.86;
    seatDummy.position.set(-0.68, 1.96, sz);
    seatDummy.updateMatrix();
    seatInstanced.setMatrixAt(sIdx++, seatDummy.matrix);

    seatDummy.position.set(0.68, 1.96, sz);
    seatDummy.updateMatrix();
    seatInstanced.setMatrixAt(sIdx++, seatDummy.matrix);
  }
  seatInstanced.instanceMatrix.needsUpdate = true;
  seatInstanced.computeBoundingSphere();
  suspensionGroup.add(seatInstanced);

  // --- 5. Tinted Optical Glass Cabin Wrap (Outer glass shell with depthWrite: false) ---
  // Sloped Panoramic Windshield
  const windshieldGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.12, 1.48, 0.06));
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.position.set(0, 2.21, halfLen - 0.16);
  windshield.rotation.x = -0.13;
  windshield.renderOrder = 2;
  suspensionGroup.add(windshield);

  // Side Glass Strips (Left & Right)
  const sideGlassGeo = track(new THREE.BoxGeometry(0.04, 1.32, BUS_LENGTH - 0.95));
  const leftGlass = new THREE.Mesh(sideGlassGeo, glassMat);
  leftGlass.position.set(BUS_WIDTH * 0.5 - 0.04, 2.19, -0.04);
  leftGlass.renderOrder = 2;
  suspensionGroup.add(leftGlass);

  const rightGlass = new THREE.Mesh(sideGlassGeo, glassMat);
  rightGlass.position.set(-BUS_WIDTH * 0.5 + 0.04, 2.19, -0.04);
  rightGlass.renderOrder = 2;
  suspensionGroup.add(rightGlass);

  // --- 6. Sculpted Rooftop Dual AC Pod + Rear Aero Spoiler + ESP32-CAM Pod ---
  const acShape = new THREE.Shape();
  acShape.moveTo(-1.65, 0);
  acShape.lineTo(1.55, 0);
  acShape.quadraticCurveTo(1.75, 0.04, 1.65, 0.22);
  acShape.lineTo(-1.55, 0.24);
  acShape.quadraticCurveTo(-1.75, 0.2, -1.65, 0);

  const acPodGeo = track(
    new THREE.ExtrudeGeometry(acShape, {
      depth: 1.44,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    }),
  );
  acPodGeo.translate(0, 0, -0.72);
  acPodGeo.rotateY(-Math.PI / 2);
  const acPod = new THREE.Mesh(acPodGeo, acUnitMat);
  acPod.position.set(0, 3.22, -0.25);
  acPod.castShadow = true;
  suspensionGroup.add(acPod);

  const acGrilleGeo = track(new THREE.BoxGeometry(1.14, 0.035, 0.56));
  for (const zOff of [-0.95, 0, 0.95]) {
    const grille = new THREE.Mesh(acGrilleGeo, chassisMat);
    grille.position.set(0, 3.47, -0.25 + zOff);
    suspensionGroup.add(grille);
  }

  // Sculpted Wheel Arch Flares (Front & Rear Left/Right)
  const archGeo = track(new THREE.TorusGeometry(WHEEL_RADIUS + 0.14, 0.055, 8, 18, Math.PI));
  archGeo.rotateY(Math.PI / 2);
  for (const az of [2.55, -2.35]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, chassisMat);
      arch.position.set(side * (BUS_WIDTH * 0.5 - 0.01), WHEEL_RADIUS + 0.02, az);
      suspensionGroup.add(arch);
    }
  }

  // Dual Windshield Wiper Blades
  const wiperGeo = track(new THREE.BoxGeometry(0.68, 0.03, 0.03));
  for (const wx of [-0.52, 0.52]) {
    const wiper = new THREE.Mesh(wiperGeo, chassisMat);
    wiper.position.set(wx, 1.56, halfLen - 0.05);
    wiper.rotation.z = 0.12;
    suspensionGroup.add(wiper);
  }

  // Rear Rooftop Spoiler
  const spoilerGeo = track(new THREE.BoxGeometry(BUS_WIDTH - 0.18, 0.12, 0.42));
  const spoiler = new THREE.Mesh(spoilerGeo, coachPaintMat);
  spoiler.position.set(0, 3.26, -halfLen + 0.42);
  spoiler.rotation.x = 0.18;
  suspensionGroup.add(spoiler);

  // Front ESP32-CAM Sensor Pod (sleek micro-camera module above upper windshield)
  const camPodGeo = track(new THREE.BoxGeometry(0.32, 0.12, 0.22));
  const camPod = new THREE.Mesh(camPodGeo, chassisMat);
  camPod.position.set(0, 3.04, halfLen - 0.32);
  suspensionGroup.add(camPod);

  const camLensGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 16));
  camLensGeo.rotateX(Math.PI / 2);
  const camLens = new THREE.Mesh(camLensGeo, cameraAccentMat);
  camLens.position.set(0, 3.04, halfLen - 0.2);
  suspensionGroup.add(camLens);

  // --- 7. Front Fascia: Grille, Destination LED, Headlights, DRLs, Plate, Mirrors, Wipers ---
  // Front Destination LED Board inside upper windshield
  const ledBoardGeo = track(new THREE.PlaneGeometry(1.45, 0.28));
  const ledBoard = new THREE.Mesh(ledBoardGeo, ledSignMat);
  ledBoard.position.set(0, 2.74, halfLen - 0.22);
  suspensionGroup.add(ledBoard);

  // Front Chrome Grille Bar + V-accent
  const grilleGeo = track(new THREE.BoxGeometry(1.32, 0.34, 0.08));
  const frontGrille = new THREE.Mesh(grilleGeo, chassisMat);
  frontGrille.position.set(0, 0.96, halfLen + 0.02);
  suspensionGroup.add(frontGrille);

  const chromeVGeo = track(new THREE.BoxGeometry(1.56, 0.06, 0.09));
  const chromeV = new THREE.Mesh(chromeVGeo, chromeTrimMat);
  chromeV.position.set(0, 1.38, halfLen + 0.01);
  suspensionGroup.add(chromeV);

  // Dual Recessed Projector Headlights + DRL strips + Real SpotLights
  const hlGeo = track(new THREE.BoxGeometry(0.36, 0.16, 0.08));
  const drlGeo = track(new THREE.BoxGeometry(0.42, 0.04, 0.08));
  const headlightBeams: THREE.SpotLight[] = [];

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(side * 0.92, 0.88, halfLen + 0.03);
    suspensionGroup.add(hl);

    const drl = new THREE.Mesh(drlGeo, drlMat);
    drl.position.set(side * 0.92, 0.75, halfLen + 0.03);
    suspensionGroup.add(drl);

    const sideMarker = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.06, 0.14)), amberMarkerMat);
    sideMarker.position.set(side * (BUS_WIDTH * 0.5 + 0.01), 0.78, 1.4);
    suspensionGroup.add(sideMarker);

    const spot = new THREE.SpotLight(0xfff4d6, 0, 48, Math.PI * 0.24, 0.55, 1.4);
    spot.position.set(side * 0.85, 0.9, halfLen + 0.1);
    spot.target.position.set(side * 0.9, 0.1, halfLen + 16);
    suspensionGroup.add(spot);
    suspensionGroup.add(spot.target);
    headlightBeams.push(spot);
  }

  // Front & Rear License Plates
  const plateGeo = track(new THREE.PlaneGeometry(0.52, 0.14));
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.58, halfLen + 0.065);
  suspensionGroup.add(frontPlate);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, 0.72, -halfLen - 0.055);
  suspensionGroup.add(rearPlate);

  // Rear Tail-lights & Reverse Lights
  const tailGeo = track(new THREE.BoxGeometry(0.44, 0.18, 0.07));
  const revGeo = track(new THREE.BoxGeometry(0.22, 0.11, 0.07));
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(tailGeo, brakeLightMaterial);
    tail.position.set(side * 0.88, 1.02, -halfLen - 0.02);
    suspensionGroup.add(tail);

    const rev = new THREE.Mesh(revGeo, reverseLightMaterial);
    rev.position.set(side * 0.88, 0.85, -halfLen - 0.02);
    suspensionGroup.add(rev);

    // High-mount upper rear clearance lights
    const hiBrake = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.07, 0.07)), brakeLightMaterial);
    hiBrake.position.set(side * 0.96, 3.04, -halfLen + 0.02);
    suspensionGroup.add(hiBrake);
  }

  // Side Rearview Coach Mirrors on curved Tubular Arms
  const mirrorHeadGeo = track(new THREE.BoxGeometry(0.14, 0.34, 0.18));
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (BUS_WIDTH * 0.5 - 0.04), 2.38, halfLen - 0.35),
      new THREE.Vector3(side * (BUS_WIDTH * 0.5 + 0.22), 2.42, halfLen - 0.05),
      new THREE.Vector3(side * (BUS_WIDTH * 0.5 + 0.24), 2.18, halfLen + 0.12),
    ]);
    const armGeo = track(new THREE.TubeGeometry(armCurve, 10, 0.025, 8, false));
    const armMesh = new THREE.Mesh(armGeo, chassisMat);
    suspensionGroup.add(armMesh);

    const mirrorHead = new THREE.Mesh(mirrorHeadGeo, coachPaintMat);
    mirrorHead.position.set(side * (BUS_WIDTH * 0.5 + 0.24), 2.1, halfLen + 0.12);
    mirrorHead.castShadow = true;
    suspensionGroup.add(mirrorHead);
  }

  // --- 8. 4 Wheel Positions (2 Steerable Front Wheels + 2 Wide Dual Rear Wheels) ---
  const wheelSpinGroups: THREE.Group[] = [];
  const frontZ = 2.55;
  const rearZ = -2.35;
  const trackHalfWidth = BUS_WIDTH * 0.5 - 0.16;

  // Front Left (+X) & Front Right (-X)
  const frontLeftSteer = new THREE.Group();
  frontLeftSteer.position.set(trackHalfWidth, WHEEL_RADIUS, frontZ);
  rootGroup.add(frontLeftSteer);
  const flWheel = createWheelAssembly(tireMat, rimMat, hubMat, discMat, false);
  frontLeftSteer.add(flWheel.wheelGroup);
  wheelSpinGroups.push(flWheel.spinGroup);

  const frontRightSteer = new THREE.Group();
  frontRightSteer.position.set(-trackHalfWidth, WHEEL_RADIUS, frontZ);
  rootGroup.add(frontRightSteer);
  const frWheel = createWheelAssembly(tireMat, rimMat, hubMat, discMat, false);
  frontRightSteer.add(frWheel.wheelGroup);
  wheelSpinGroups.push(frWheel.spinGroup);

  // Rear Left (+X) & Rear Right (-X)
  const rlWheel = createWheelAssembly(tireMat, rimMat, hubMat, discMat, true);
  rlWheel.wheelGroup.position.set(trackHalfWidth - 0.04, WHEEL_RADIUS, rearZ);
  rootGroup.add(rlWheel.wheelGroup);
  wheelSpinGroups.push(rlWheel.spinGroup);

  const rrWheel = createWheelAssembly(tireMat, rimMat, hubMat, discMat, true);
  rrWheel.wheelGroup.position.set(-trackHalfWidth + 0.04, WHEEL_RADIUS, rearZ);
  rootGroup.add(rrWheel.wheelGroup);
  wheelSpinGroups.push(rrWheel.spinGroup);

  // Track wheel geometries for clean disposal
  rootGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      disposables.push(obj.geometry);
    }
  });

  return {
    rootGroup,
    suspensionGroup,
    frontLeftSteer,
    frontRightSteer,
    wheelSpinGroups,
    brakeLightMaterial,
    reverseLightMaterial,
    headlightBeams,
    setHeadlightIntensity: (nightMode: boolean): void => {
      const intensity = nightMode ? 55 : 0;
      for (const spot of headlightBeams) {
        spot.intensity = intensity;
      }
      headlightMat.emissiveIntensity = nightMode ? 3.2 : 1.4;
      drlMat.emissiveIntensity = nightMode ? 2.2 : 1.2;
    },
    dispose: (): void => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
