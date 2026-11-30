import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  isValidApkBuffer,
  isValidPublicHttpsUrl,
  parseVersionCode,
  sanitizeVersionName,
} from './apkUtils.ts';
import { createZipArchive } from './zipBuilder.ts';

test('isValidApkBuffer accepts genuine PKZIP archive containing AndroidManifest.xml', () => {
  const validApk = createZipArchive([
    { path: 'AndroidManifest.xml', content: randomBytes(1200) },
    { path: 'classes.dex', content: randomBytes(1200) },
  ]);
  assert.equal(isValidApkBuffer(validApk).valid, true);
});

test('isValidApkBuffer rejects plain zip without AndroidManifest.xml or non-zip files', () => {
  const nonApkZip = createZipArchive([
    { path: 'readme.txt', content: Buffer.from('hello world '.repeat(150)) },
  ]);
  assert.equal(isValidApkBuffer(nonApkZip).valid, false);
  assert.equal(isValidApkBuffer(Buffer.from('not-an-apk'.repeat(200))).valid, false);
});

test('sanitizeVersionName and parseVersionCode sanitize invalid inputs', () => {
  assert.equal(sanitizeVersionName(' 1.2.0-beta! '), '1.2.0-beta');
  assert.equal(parseVersionCode('42'), 42);
  assert.equal(parseVersionCode(-5), 1);
});

test('isValidPublicHttpsUrl allows public https release links and blocks private/http links', () => {
  assert.equal(isValidPublicHttpsUrl('https://github.com/user/repo/releases/download/v1/app.apk'), true);
  assert.equal(isValidPublicHttpsUrl('http://example.com/app.apk'), false);
  assert.equal(isValidPublicHttpsUrl('https://192.168.1.5/app.apk'), false);
  assert.equal(isValidPublicHttpsUrl('javascript:alert(1)'), false);
});
