import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { SCENE_TRIGGER, decodeStatus, resetState, wallbox } from '../src/devices/wallbox.js';
import { normalizeConfig } from '../src/config.js';
import { chargingRegisters, installFakeWallbox } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ host: '192.168.1.50' });
const declaration = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

beforeEach(() => resetState());

function assertDeclaredOutputs(key, outputs) {
  const declared = keysOf(declaration('scene_actions', key).outputs);
  for (const name of Object.keys(outputs)) {
    assert.ok(declared.includes(name), `output "${name}" is not declared, the core drops it`);
  }
}

test('set_charging_enabled writes the remote lock and returns its output', async () => {
  const fake = installFakeWallbox();
  const outputs = await SCENE_ACTIONS.set_charging_enabled(createFakeGladys(), {
    fields: { enabled: false },
    config,
  });
  assert.deepEqual(outputs, { charging_enabled: false });
  assert.deepEqual(fake.writes, [{ address: 259, value: 0 }]);
  assertDeclaredOutputs('set_charging_enabled', outputs);
});

test('set_max_current writes the limit and refuses out-of-range values', async () => {
  const fake = installFakeWallbox();
  const gladys = createFakeGladys();
  const outputs = await SCENE_ACTIONS.set_max_current(gladys, { fields: { current: 8 }, config });
  assert.deepEqual(outputs, { current: 8 });
  assert.deepEqual(fake.writes, [{ address: 261, value: 80 }]);
  assertDeclaredOutputs('set_max_current', outputs);
  await assert.rejects(
    SCENE_ACTIONS.set_max_current(gladys, { fields: { current: 40 }, config }),
    RangeError,
  );
});

test('refresh_status reads the wallbox and returns the declared outputs', async () => {
  installFakeWallbox();
  const outputs = await SCENE_ACTIONS.refresh_status(createFakeGladys(), { config });
  assert.deepEqual(outputs, { power: 7000, charging: true, plugged: true });
  assertDeclaredOutputs('refresh_status', outputs);
});

test('every trigger event only carries keys the trigger declares, with real values', async () => {
  const fake = installFakeWallbox();
  const gladys = createFakeGladys();
  await wallbox.onPoll(gladys, config);
  fake.registers.input[0] = 11; // error: three events at once
  await wallbox.onPoll(gladys, config);
  assert.ok(gladys.fake.sceneEvents.length > 0);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declaration('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `data.${name} is not declared for ${key}`);
      assert.ok(value === null || typeof value !== 'object');
    }
  }
  assert.ok(gladys.fake.sceneEvents.some((event) => event.key === SCENE_TRIGGER.WALLBOX_ERROR));
});

test('every declared trigger can fire', () => {
  const { input, holding } = chargingRegisters();
  assert.ok(decodeStatus(input, holding));
  assert.deepEqual(keysOf(manifest.scene_triggers).sort(), Object.values(SCENE_TRIGGER).sort());
});
