import type { MotorCommand } from '../types/rover';

export interface Vec2 {
  readonly x: number;
  readonly z: number;
}

export interface TrackSample {
  readonly x: number;
  readonly z: number;
  readonly tx: number; // unit tangent x
  readonly tz: number; // unit tangent z
  readonly nx: number; // unit right normal x
  readonly nz: number; // unit right normal z
  readonly dist: number; // cumulative arc distance from start
}

export interface HalteCheckpoint {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly tx: number;
  readonly tz: number;
}

export interface DrivingInput {
  readonly throttle: number; // -1..1 (1 = forward, -1 = reverse)
  readonly steer: number; // -1..1 (-1 = left, 1 = right)
  readonly brake: boolean; // spacebar / emergency brake
}

export interface BusSimState {
  x: number;
  z: number;
  heading: number; // radians; 0 points toward +Z, +PI/2 points toward +X
  speed: number; // m/s (forward positive, reverse negative)
  steerAngle: number; // front wheel radians (-MAX_STEER..+MAX_STEER)
  wheelSpin: number; // accumulated rolling angle (radians)
  bodyPitch: number; // radians (positive = nose down)
  bodyRoll: number; // radians (positive = lean right)
  isBraking: boolean;
  isOffRoad: boolean;
  nextCheckpointIndex: number;
  checkpointsCollected: number;
  laps: number;
  score: number;
  distanceMeters: number;
  elapsedSeconds: number;
  topSpeedKmh: number;
  lastCheckpointBanner: string | null;
  bannerTimer: number;
}

export const ROAD_HALF_WIDTH = 6.2; // 12.4m wide 2-lane scenic highway
export const BUS_LENGTH = 8.8;
export const BUS_WIDTH = 2.5;
export const BUS_WHEELBASE = 4.9;
export const WHEEL_RADIUS = 0.52;
export const MAX_STEER_RAD = 0.54; // ~31 degrees
export const MAX_FWD_SPEED = 24.5; // ~88 km/h
export const MAX_REV_SPEED = -8.5; // ~30 km/h
export const CHECKPOINT_CAPTURE_RADIUS = 9.5;
export const ARENA_BOUND_RADIUS = 190;

const CONTROL_POINTS: readonly Vec2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 48 },
  { x: 14, z: 92 },
  { x: 52, z: 112 },
  { x: 96, z: 98 },
  { x: 118, z: 54 },
  { x: 102, z: 8 },
  { x: 74, z: -26 },
  { x: 92, z: -74 },
  { x: 64, z: -112 },
  { x: 16, z: -108 },
  { x: -16, z: -72 },
  { x: -12, z: -34 },
];

const HALTE_DEFS: ReadonlyArray<{ readonly code: string; readonly name: string; readonly fraction: number }> = [
  { code: 'H-01', name: 'Terminal Induk', fraction: 0.05 },
  { code: 'H-02', name: 'Gerbang Kota', fraction: 0.21 },
  { code: 'H-03', name: 'Jembatan Layang', fraction: 0.38 },
  { code: 'H-04', name: 'Tikungan Pesisir', fraction: 0.55 },
  { code: 'H-05', name: 'Rest Area KM 04', fraction: 0.72 },
  { code: 'H-06', name: 'Simpang Taman', fraction: 0.89 },
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildTrackSamples(samplesCount = 360): {
  samples: TrackSample[];
  totalLength: number;
  checkpoints: HalteCheckpoint[];
} {
  const n = CONTROL_POINTS.length;
  const raw: Vec2[] = [];

  for (let i = 0; i < samplesCount; i++) {
    const u = (i / samplesCount) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);

    const p0 = CONTROL_POINTS[(seg - 1 + n) % n];
    const p1 = CONTROL_POINTS[seg];
    const p2 = CONTROL_POINTS[(seg + 1) % n];
    const p3 = CONTROL_POINTS[(seg + 2) % n];

    raw.push({
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
      z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
    });
  }

  const samples: TrackSample[] = [];
  let totalLength = 0;

  for (let i = 0; i < samplesCount; i++) {
    const curr = raw[i];
    const prev = raw[(i - 1 + samplesCount) % samplesCount];
    const next = raw[(i + 1) % samplesCount];

    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const nx = -tz;
    const nz = tx;

    samples.push({
      x: curr.x,
      z: curr.z,
      tx,
      tz,
      nx,
      nz,
      dist: totalLength,
    });
  }

  // Add closing segment distance
  totalLength += Math.hypot(raw[0].x - raw[samplesCount - 1].x, raw[0].z - raw[samplesCount - 1].z);

  const checkpoints: HalteCheckpoint[] = HALTE_DEFS.map((def, idx) => {
    const sampleIdx = Math.floor(def.fraction * samplesCount) % samplesCount;
    const s = samples[sampleIdx];
    return {
      id: idx + 1,
      code: def.code,
      name: def.name,
      x: s.x,
      z: s.z,
      tx: s.tx,
      tz: s.tz,
    };
  });

  return { samples, totalLength, checkpoints };
}

export function nearestTrackPoint(
  x: number,
  z: number,
  samples: readonly TrackSample[],
): { sample: TrackSample; distance: number; index: number } {
  let bestIdx = 0;
  let bestDistSq = Infinity;

  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  return {
    sample: samples[bestIdx],
    distance: Math.sqrt(bestDistSq),
    index: bestIdx,
  };
}

export function resolveDrivingInput(
  pressedKeys: ReadonlySet<string>,
  activeCommand: MotorCommand,
): DrivingInput {
  const hasW = pressedKeys.has('w') || pressedKeys.has('arrowup');
  const hasS = pressedKeys.has('s') || pressedKeys.has('arrowdown');
  const hasA = pressedKeys.has('a') || pressedKeys.has('arrowleft');
  const hasD = pressedKeys.has('d') || pressedKeys.has('arrowright');
  const hasSpace = pressedKeys.has(' ');

  if (hasW || hasS || hasA || hasD || hasSpace) {
    let throttle = 0;
    if (hasW && !hasS) throttle = 1;
    else if (hasS && !hasW) throttle = -1;

    let steer = 0;
    if (hasA && !hasD) steer = -1;
    else if (hasD && !hasA) steer = 1;

    // Gentle forward assist if only steering key pressed while stopped
    if (throttle === 0 && steer !== 0 && !hasSpace) {
      throttle = 0.42;
    }

    return { throttle, steer, brake: hasSpace };
  }

  // Fallback to D-Pad / ControlDeck single activeCommand
  switch (activeCommand) {
    case 'F':
      return { throttle: 1, steer: 0, brake: false };
    case 'B':
      return { throttle: -1, steer: 0, brake: false };
    case 'L':
      return { throttle: 0.48, steer: -1, brake: false };
    case 'R':
      return { throttle: 0.48, steer: 1, brake: false };
    case 'S':
    default:
      return { throttle: 0, steer: 0, brake: false };
  }
}

export function createInitialBusState(samples: readonly TrackSample[]): BusSimState {
  const start = samples[0] ?? { x: 0, z: 0, tx: 0, tz: 1 };
  const heading = Math.atan2(start.tx, start.tz);

  return {
    x: start.x,
    z: start.z,
    heading,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    isBraking: false,
    isOffRoad: false,
    nextCheckpointIndex: 0,
    checkpointsCollected: 0,
    laps: 0,
    score: 0,
    distanceMeters: 0,
    elapsedSeconds: 0,
    topSpeedKmh: 0,
    lastCheckpointBanner: null,
    bannerTimer: 0,
  };
}

export function stepBusSimulation(
  state: BusSimState,
  input: DrivingInput,
  dtRaw: number,
  samples: readonly TrackSample[],
  checkpoints: readonly HalteCheckpoint[],
): { checkpointCaptured: HalteCheckpoint | null } {
  const dt = Math.min(Math.max(dtRaw, 0), 0.05);
  state.elapsedSeconds += dt;

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0) {
      state.lastCheckpointBanner = null;
    }
  }

  // Smooth steering response (faster return to center, weighted bus feel)
  // Screen left (-1) increases heading in right-handed XZ plane where +X is sin(h), +Z is cos(h)
  const targetSteer = -input.steer * MAX_STEER_RAD;
  const steerLerp = 1 - Math.exp(-(input.steer === 0 ? 7.5 : 5.5) * dt);
  state.steerAngle += (targetSteer - state.steerAngle) * steerLerp;

  // Longitudinal dynamics (acceleration, drag, off-road resistance, braking)
  const nearestBefore = nearestTrackPoint(state.x, state.z, samples);
  const offRoad = nearestBefore.distance > ROAD_HALF_WIDTH - 0.6;
  state.isOffRoad = offRoad;

  const accelRate = 11.5;
  const reverseAccel = 7.5;
  const brakeDecel = 26.0;
  const coastDrag = offRoad ? 5.2 : 2.1;

  let braking = input.brake;
  let targetPitch = 0;

  if (input.brake) {
    const sign = Math.sign(state.speed);
    const nextMag = Math.max(0, Math.abs(state.speed) - brakeDecel * dt);
    state.speed = sign * nextMag;
    targetPitch = sign > 0 ? 0.032 : sign < 0 ? -0.02 : 0;
  } else if (input.throttle > 0) {
    if (state.speed < -0.5) {
      // Braking from reverse before moving forward
      braking = true;
      state.speed = Math.min(0, state.speed + brakeDecel * dt);
      targetPitch = -0.025;
    } else {
      const cap = offRoad ? MAX_FWD_SPEED * 0.58 : MAX_FWD_SPEED;
      state.speed = Math.min(cap, state.speed + input.throttle * accelRate * dt);
      targetPitch = -0.018 * input.throttle;
    }
  } else if (input.throttle < 0) {
    if (state.speed > 0.5) {
      // Service braking before engaging reverse
      braking = true;
      state.speed = Math.max(0, state.speed - brakeDecel * 0.85 * dt);
      targetPitch = 0.028;
    } else {
      state.speed = Math.max(MAX_REV_SPEED, state.speed + input.throttle * reverseAccel * dt);
      targetPitch = 0.015;
    }
  } else {
    // Natural rolling resistance
    const mag = Math.max(0, Math.abs(state.speed) - coastDrag * dt);
    state.speed = Math.sign(state.speed) * mag;
  }

  state.isBraking = braking;

  // Bicycle kinematics for realistic bus turning radius
  const angularVel =
    Math.abs(state.speed) > 0.05
      ? (state.speed / BUS_WHEELBASE) * Math.tan(state.steerAngle)
      : 0;

  state.heading += angularVel * dt;

  const moveDist = state.speed * dt;
  state.x += Math.sin(state.heading) * moveDist;
  state.z += Math.cos(state.heading) * moveDist;
  state.distanceMeters += Math.abs(moveDist);

  // Soft outer perimeter clamp so bus never leaves the modeled scenic terrain
  const radial = Math.hypot(state.x, state.z);
  if (radial > ARENA_BOUND_RADIUS) {
    const scale = ARENA_BOUND_RADIUS / radial;
    state.x *= scale;
    state.z *= scale;
    state.speed *= 0.65;
  }

  // Rolling wheels & suspension pitch/roll
  state.wheelSpin += moveDist / WHEEL_RADIUS;
  const targetRoll = THREE_CLAMP(
    angularVel * state.speed * 0.018,
    -0.055,
    0.055,
  );
  const suspLerp = 1 - Math.exp(-8.0 * dt);
  state.bodyPitch += (targetPitch - state.bodyPitch) * suspLerp;
  state.bodyRoll += (targetRoll - state.bodyRoll) * suspLerp;

  const speedKmh = Math.abs(state.speed) * 3.6;
  if (speedKmh > state.topSpeedKmh) {
    state.topSpeedKmh = speedKmh;
  }

  // Checkpoint capture logic
  let checkpointCaptured: HalteCheckpoint | null = null;
  if (checkpoints.length > 0) {
    const targetCp = checkpoints[state.nextCheckpointIndex];
    const distToCp = Math.hypot(state.x - targetCp.x, state.z - targetCp.z);
    if (distToCp <= CHECKPOINT_CAPTURE_RADIUS) {
      checkpointCaptured = targetCp;
      state.checkpointsCollected += 1;
      state.score += 150;
      const nextIdx = (state.nextCheckpointIndex + 1) % checkpoints.length;
      if (nextIdx === 0) {
        state.laps += 1;
        state.score += 500;
        state.lastCheckpointBanner = `LAP ${state.laps} SELESAI · +650 PTS`;
      } else {
        state.lastCheckpointBanner = `${targetCp.code} ${targetCp.name.toUpperCase()} · +150 PTS`;
      }
      state.nextCheckpointIndex = nextIdx;
      state.bannerTimer = 2.8;
    }
  }

  return { checkpointCaptured };
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

export function getBusGear(state: BusSimState): 'D' | 'R' | 'N' {
  if (state.speed > 0.25) return 'D';
  if (state.speed < -0.25) return 'R';
  return 'N';
}

export function getBusSpeedKmh(state: BusSimState): number {
  return Math.round(Math.abs(state.speed) * 3.6);
}
