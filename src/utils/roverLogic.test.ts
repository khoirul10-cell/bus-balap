import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_CONSTRAINTS,
  buildStreamUrl,
  buildWebSocketUrl,
  canAccessAdminPanel,
  computeSignalQuality,
  createSafeCallsign,
  detectDefaultConnectionMode,
  getMotorPinState,
  isMixedContentBlocked,
  mapKeyToCommand,
  resolveConnectionEndpoints,
  resolveDirectionCommand,
  resolveSafeActiveTab,
  sanitizeCallsign,
  sanitizeDisplayName,
  validateIpHost,
  validatePort,
  validateTunnelUrl,
} from './roverLogic';
import {
  cycleThemePreference,
  getThemeLabel,
  parseThemePreference,
  resolveTheme,
} from './theme';

test('mapKeyToCommand maps WASD, arrows, and spacebar accurately', () => {
  // Normal mapping (invertFB = false, invertLR = false)
  assert.equal(mapKeyToCommand('w'), 'F');
  assert.equal(mapKeyToCommand('W'), 'F');
  assert.equal(mapKeyToCommand('ArrowUp'), 'F');
  assert.equal(mapKeyToCommand('s'), 'B');
  assert.equal(mapKeyToCommand('ArrowDown'), 'B');
  assert.equal(mapKeyToCommand('a'), 'L');
  assert.equal(mapKeyToCommand('ArrowLeft'), 'L');
  assert.equal(mapKeyToCommand('d'), 'R');
  assert.equal(mapKeyToCommand('ArrowRight'), 'R');
  assert.equal(mapKeyToCommand(' '), 'S');
  assert.equal(mapKeyToCommand('x'), null);

  // Inverted mapping matching user tactical dashboard (W->B, S->F, A->R, D->L)
  assert.equal(mapKeyToCommand('w', true, true), 'B');
  assert.equal(mapKeyToCommand('s', true, true), 'F');
  assert.equal(mapKeyToCommand('a', true, true), 'R');
  assert.equal(mapKeyToCommand('d', true, true), 'L');
});

test('resolveDirectionCommand handles both normal and inverted directions', () => {
  assert.equal(resolveDirectionCommand('up', false, false), 'F');
  assert.equal(resolveDirectionCommand('down', false, false), 'B');
  assert.equal(resolveDirectionCommand('left', false, false), 'L');
  assert.equal(resolveDirectionCommand('right', false, false), 'R');

  // When inverted
  assert.equal(resolveDirectionCommand('up', true, true), 'B');
  assert.equal(resolveDirectionCommand('down', true, true), 'F');
  assert.equal(resolveDirectionCommand('left', true, true), 'R');
  assert.equal(resolveDirectionCommand('right', true, true), 'L');
});

test('computeSignalQuality calculates accurate RSSI bars and latency labels', () => {
  const simulated = computeSignalQuality('simulated', null, null);
  assert.equal(simulated.bars, 4);
  assert.equal(simulated.label, 'SIMULASI AKTIF');

  const disconnected = computeSignalQuality('disconnected', null, null);
  assert.equal(disconnected.bars, 0);

  const strongDbm = computeSignalQuality('connected', -50, 20);
  assert.equal(strongDbm.bars, 4);
  assert.ok(strongDbm.label.includes('-50 dBm'));

  const midDbm = computeSignalQuality('connected', -75, 45);
  assert.equal(midDbm.bars, 2);

  const weakDbm = computeSignalQuality('connected', -88, 120);
  assert.equal(weakDbm.bars, 1);
});

test('getMotorPinState matches ESP32-CAM L298N logic', () => {
  const forward = getMotorPinState('F');
  assert.deepEqual(
    { in1: forward.in1, in2: forward.in2, in3: forward.in3, in4: forward.in4 },
    { in1: true, in2: false, in3: true, in4: false },
  );
  const reverse = getMotorPinState('B');
  assert.deepEqual(
    { in1: reverse.in1, in2: reverse.in2, in3: reverse.in3, in4: reverse.in4 },
    { in1: false, in2: true, in3: false, in4: true },
  );
  const right = getMotorPinState('R');
  assert.deepEqual(
    { in1: right.in1, in2: right.in2, in3: right.in3, in4: right.in4 },
    { in1: true, in2: false, in3: false, in4: true },
  );
  const left = getMotorPinState('L');
  assert.deepEqual(
    { in1: left.in1, in2: left.in2, in3: left.in3, in4: left.in4 },
    { in1: false, in2: true, in3: true, in4: false },
  );
  const stop = getMotorPinState('S');
  assert.deepEqual(
    { in1: stop.in1, in2: stop.in2, in3: stop.in3, in4: stop.in4 },
    { in1: false, in2: false, in3: false, in4: false },
  );
});

test('validateIpHost strips protocols/ports and validates characters', () => {
  assert.deepEqual(validateIpHost('192.168.221.206'), { valid: true, sanitized: '192.168.221.206' });
  assert.deepEqual(validateIpHost('http://192.168.1.50:80/stream'), { valid: true, sanitized: '192.168.1.50' });
  assert.equal(validateIpHost('').valid, false);
  assert.equal(validateIpHost('192.168.1.1$bad').valid, false);
});

test('buildStreamUrl and buildWebSocketUrl match ESP32-CAM endpoints', () => {
  assert.equal(buildStreamUrl('192.168.221.206', 80, '/stream'), 'http://192.168.221.206/stream');
  assert.equal(buildStreamUrl('192.168.221.206', 8080, 'stream'), 'http://192.168.221.206:8080/stream');
  assert.equal(buildWebSocketUrl('192.168.221.206', 81), 'ws://192.168.221.206:81');
});

test('resolveConnectionEndpoints resolves separate streamVideoUrl and websocketUrl correctly', () => {
  const resolved = resolveConnectionEndpoints({
    streamVideoUrl: 'https://keen-shape-given-bailey.trycloudflare.com/stream',
    websocketUrl: 'ws://192.168.221.206:81',
  });
  assert.equal(resolved.streamUrl, 'https://keen-shape-given-bailey.trycloudflare.com/stream');
  assert.equal(resolved.wsUrl, 'ws://192.168.221.206:81');
  assert.equal(resolved.label, 'LOKAL WS');

  const resolvedWss = resolveConnectionEndpoints({
    streamVideoUrl: 'https://keen-shape-given-bailey.trycloudflare.com/stream',
    websocketUrl: 'wss://connecting-dependence-toddler-asks.trycloudflare.com',
  });
  assert.equal(resolvedWss.wsUrl, 'wss://connecting-dependence-toddler-asks.trycloudflare.com');
  assert.equal(resolvedWss.label, 'TUNNEL WSS');
});

test('isMixedContentBlocked detects HTTPS -> HTTP/WS LAN targets', () => {
  assert.equal(isMixedContentBlocked('https:', 'http://192.168.221.206/stream'), true);
  assert.equal(isMixedContentBlocked('https:', 'ws://192.168.221.206:81'), true);
  assert.equal(isMixedContentBlocked('https:', 'http://localhost/stream'), false);
  assert.equal(isMixedContentBlocked('http:', 'ws://192.168.221.206:81'), false);
});

test('port and blueprint sanitizers respect schema limits', () => {
  assert.equal(validatePort(80), true);
  assert.equal(validatePort(81), true);
  assert.equal(validatePort(0), false);
  assert.equal(validatePort(70000), false);
  assert.equal(sanitizeDisplayName('a'.repeat(120)).length, BLUEPRINT_CONSTRAINTS.MAX_DISPLAY_NAME);
  assert.equal(sanitizeCallsign('b'.repeat(40)).length, BLUEPRINT_CONSTRAINTS.MAX_CALLSIGN);
  assert.equal(createSafeCallsign(null, 'roni@example.com'), 'roni');
});

test('canAccessAdminPanel strictly restricts admin menu and access to verified admins only', () => {
  // Demo/preview mode must never access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: true,
      email: BLUEPRINT_CONSTRAINTS.BOOTSTRAP_ADMIN_EMAIL,
      emailVerified: true,
      profileRole: 'admin',
      hasAdminMarker: true,
    }),
    false,
  );

  // Unverified email must never access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: BLUEPRINT_CONSTRAINTS.BOOTSTRAP_ADMIN_EMAIL,
      emailVerified: false,
      profileRole: 'admin',
      hasAdminMarker: true,
    }),
    false,
  );

  // Regular operator or viewer cannot access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: 'operator@gmail.com',
      emailVerified: true,
      profileRole: 'operator',
      hasAdminMarker: false,
    }),
    false,
  );
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: 'viewer@gmail.com',
      emailVerified: true,
      profileRole: 'viewer',
      hasAdminMarker: false,
    }),
    false,
  );

  // Profile role admin without Firestore admin marker cannot access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: 'fakeadmin@gmail.com',
      emailVerified: true,
      profileRole: 'admin',
      hasAdminMarker: false,
    }),
    false,
  );

  // Bootstrapped admin with verified email can access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: BLUEPRINT_CONSTRAINTS.BOOTSTRAP_ADMIN_EMAIL,
      emailVerified: true,
      profileRole: 'operator',
      hasAdminMarker: false,
    }),
    true,
  );

  // Promoted verified admin with marker can access admin
  assert.equal(
    canAccessAdminPanel({
      isDemoMode: false,
      email: 'promoted.admin@gmail.com',
      emailVerified: true,
      profileRole: 'admin',
      hasAdminMarker: true,
    }),
    true,
  );

  // Tab fallback blocks non-admin from staying on admin tab
  assert.equal(resolveSafeActiveTab('admin', false, 'cockpit'), 'cockpit');
  assert.equal(resolveSafeActiveTab('admin', true, 'cockpit'), 'admin');
  assert.equal(resolveSafeActiveTab('profile', false, 'cockpit'), 'profile');
});

test('theme helpers default to system preference and cycle cleanly', () => {
  assert.equal(parseThemePreference(null), 'system');
  assert.equal(parseThemePreference('invalid'), 'system');
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('dark'), 'dark');

  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');

  assert.equal(cycleThemePreference('system'), 'light');
  assert.equal(cycleThemePreference('light'), 'dark');
  assert.equal(cycleThemePreference('dark'), 'system');

  assert.equal(getThemeLabel('system'), 'Otomatis');
  assert.equal(getThemeLabel('light'), 'Siang');
  assert.equal(getThemeLabel('dark'), 'Malam');
});


