import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and an empty host with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, host: '' });
});

test('normalizeConfig coerces form strings and trims the host', () => {
  const config = normalizeConfig({ host: ' 192.168.1.50 ', port: '1502', unit_id: '2' });
  assert.equal(config.host, '192.168.1.50');
  assert.equal(config.port, 1502);
  assert.equal(config.unit_id, 2);
});

test('normalizeConfig falls back to the defaults on garbage numbers', () => {
  assert.equal(normalizeConfig({ port: 'abc' }).port, 502);
});
