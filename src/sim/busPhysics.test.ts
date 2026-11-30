import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_BOUND_RADIUS,
  buildTrackSamples,
  createInitialBusState,
  getBusGear,
  getBusSpeedKmh,
  resolveDrivingInput,
  stepBusSimulation,
} from './busPhysics.ts';

test('buildTrackSamples generates closed loop samples and 6 checkpoints', () => {
  const { samples, totalLength, checkpoints } = buildTrackSamples(240);
  assert.equal(samples.length, 240);
  assert.equal(checkpoints.length, 6);
  assert.ok(totalLength > 300, 'Track circumference should be scenic highway scale (> 300m)');
  assert.equal(checkpoints[0].code, 'H-01');
  assert.equal(checkpoints[5].code, 'H-06');
});

test('forward throttle accelerates bus and updates gear D and wheel spin', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);
  const startX = bus.x;
  const startZ = bus.z;

  for (let i = 0; i < 40; i++) {
    stepBusSimulation(bus, { throttle: 1, steer: 0, brake: false }, 0.03, samples, checkpoints);
  }

  assert.ok(bus.speed > 5, 'Bus should accelerate forward');
  assert.equal(getBusGear(bus), 'D');
  assert.ok(getBusSpeedKmh(bus) > 15);
  assert.ok(bus.wheelSpin > 0);
  assert.ok(Math.hypot(bus.x - startX, bus.z - startZ) > 2);
});

test('reverse throttle engages gear R and moves backward', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);

  for (let i = 0; i < 25; i++) {
    stepBusSimulation(bus, { throttle: -1, steer: 0, brake: false }, 0.03, samples, checkpoints);
  }

  assert.ok(bus.speed < -1);
  assert.equal(getBusGear(bus), 'R');
});

test('emergency brake rapidly stops moving bus and engages braking pitch', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);

  for (let i = 0; i < 30; i++) {
    stepBusSimulation(bus, { throttle: 1, steer: 0, brake: false }, 0.03, samples, checkpoints);
  }
  const peakSpeed = bus.speed;
  stepBusSimulation(bus, { throttle: 0, steer: 0, brake: true }, 0.05, samples, checkpoints);

  assert.equal(bus.isBraking, true);
  assert.ok(bus.speed < peakSpeed);
});

test('steering left/right turns front wheels and rotates bus heading when moving', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);
  const initialHeading = bus.heading;

  for (let i = 0; i < 25; i++) {
    stepBusSimulation(bus, { throttle: 1, steer: 1, brake: false }, 0.03, samples, checkpoints);
  }

  assert.ok(bus.steerAngle < 0, 'Right steer input turns right (negative yaw delta)');
  assert.notEqual(bus.heading, initialHeading);
});

test('checkpoint capture advances index, adds score, and increments laps', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);

  for (let i = 0; i < checkpoints.length; i++) {
    bus.x = checkpoints[i].x;
    bus.z = checkpoints[i].z;
    const { checkpointCaptured } = stepBusSimulation(
      bus,
      { throttle: 0, steer: 0, brake: false },
      0.016,
      samples,
      checkpoints,
    );
    assert.equal(checkpointCaptured?.id, checkpoints[i].id);
  }

  assert.equal(bus.checkpointsCollected, 6);
  assert.equal(bus.laps, 1);
  assert.equal(bus.nextCheckpointIndex, 0);
  assert.equal(bus.score, 6 * 150 + 500);
});

test('arena boundary clamps position cleanly within playable terrain', () => {
  const { samples, checkpoints } = buildTrackSamples();
  const bus = createInitialBusState(samples);
  bus.x = ARENA_BOUND_RADIUS + 40;
  bus.z = 0;
  bus.speed = 10;

  stepBusSimulation(bus, { throttle: 0, steer: 0, brake: false }, 0.02, samples, checkpoints);
  assert.ok(Math.hypot(bus.x, bus.z) <= ARENA_BOUND_RADIUS + 0.01);
  assert.equal(bus.isOffRoad, true);
});

test('resolveDrivingInput supports combined WASD keys and D-pad fallback', () => {
  const combined = resolveDrivingInput(new Set(['w', 'd']), 'S');
  assert.equal(combined.throttle, 1);
  assert.equal(combined.steer, 1);

  const dpadTurn = resolveDrivingInput(new Set(), 'L');
  assert.ok(dpadTurn.throttle > 0);
  assert.equal(dpadTurn.steer, -1);

  const brake = resolveDrivingInput(new Set([' ']), 'F');
  assert.equal(brake.brake, true);
});
