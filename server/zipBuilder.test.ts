import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32, createZipArchive } from './zipBuilder.ts';

test('crc32 produces standard IEEE 802.3 checksum', () => {
  assert.equal(crc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);
});

test('createZipArchive creates valid PKZIP header, central directory, and EOCD', () => {
  const archive = createZipArchive([
    { path: 'android-app/settings.gradle.kts', content: Buffer.from('rootProject.name = "BusCamRover"\n') },
    { path: 'android-app/app/src/main/MainActivity.kt', content: Buffer.from('class MainActivity {}\n'.repeat(20)) },
  ]);

  assert.equal(archive.readUInt32LE(0), 0x04034b50); // Local file header signature
  const eocdOffset = archive.length - 22;
  assert.equal(archive.readUInt32LE(eocdOffset), 0x06054b50); // End of central directory
  assert.equal(archive.readUInt16LE(eocdOffset + 8), 2); // 2 entries
  assert.ok(archive.includes(Buffer.from('android-app/settings.gradle.kts')));
  assert.ok(archive.includes(Buffer.from('android-app/app/src/main/MainActivity.kt')));
});
