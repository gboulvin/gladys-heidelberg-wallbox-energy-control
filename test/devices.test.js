import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDiscoveredDevices,
  createPoller,
  findBlueprintByDevice,
} from '../src/devices/index.js';
import {
  decodeStatus,
  detectEvents,
  resetState,
  useClientFactory,
  wallbox,
} from '../src/devices/wallbox.js';
import { normalizeConfig } from '../src/config.js';
import { chargingRegisters, installFakeWallbox } from './helpers.js';

const config = normalizeConfig({ host: '192.168.1.50' });

beforeEach(() => resetState());

test('Gladys accepts the discovery payload', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  assert.equal(gladys.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the external id follows the Modbus unit, not the host', () => {
  const gladys = createFakeGladys();
  const a = wallbox.deviceExternalId(gladys, normalizeConfig({ host: 'a', unit_id: 3 }));
  const b = wallbox.deviceExternalId(gladys, normalizeConfig({ host: 'b', unit_id: 3 }));
  assert.equal(a, b);
  assert.notEqual(a, wallbox.deviceExternalId(gladys, config));
});

test('the device is polled every minute and routed by external id', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, config);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(findBlueprintByDevice(gladys, device, config), wallbox);
  assert.equal(findBlueprintByDevice(gladys, { external_id: 'other' }, config), undefined);
});

test('decodeStatus reads the registers', () => {
  const { input, holding } = chargingRegisters();
  const status = decodeStatus(input, holding);
  assert.equal(status.state, 'C1');
  assert.equal(status.charging, true);
  assert.equal(status.plugged, true);
  assert.equal(status.error, false);
  assert.deepEqual(status.currents, [10, 10.1, 10.2]);
  assert.equal(status.temperature, 38.5);
  assert.deepEqual(status.voltages, [230, 231, 232]);
  assert.equal(status.power, 7000);
  assert.equal(status.energySinceStartKwh, 1.5);
  assert.equal(status.energyTotalKwh, 123);
  assert.equal(status.chargingEnabled, true);
  assert.equal(status.maxCurrent, 16);
});

test('decodeStatus handles an idle, locked wallbox without a current limit', () => {
  const { input } = chargingRegisters();
  const status = decodeStatus([2, ...input.slice(1)], [0, 0, 0]);
  assert.equal(status.plugged, false);
  assert.equal(status.charging, false);
  assert.equal(status.chargingEnabled, false);
  assert.equal(status.maxCurrent, null);
  assert.equal(decodeStatus([11, ...input.slice(1)], [1, 0, 0]).error, true);
});

test('detectEvents fires on transitions only, and not on the first read', () => {
  const { input, holding } = chargingRegisters();
  const idle = decodeStatus([2, ...input.slice(1)], holding);
  const plugged = decodeStatus([4, ...input.slice(1)], holding);
  const charging = decodeStatus(input, holding);
  const error = decodeStatus([11, ...input.slice(1)], holding);
  assert.deepEqual(detectEvents(null, charging), []);
  assert.deepEqual(detectEvents(charging, charging), []);
  assert.deepEqual(detectEvents(idle, plugged), ['vehicle_connected']);
  assert.deepEqual(detectEvents(plugged, charging), ['charging_started']);
  assert.deepEqual(detectEvents(charging, plugged), ['charging_stopped']);
  assert.deepEqual(detectEvents(plugged, idle), ['vehicle_disconnected']);
  assert.deepEqual(detectEvents(charging, error), [
    'vehicle_disconnected',
    'charging_stopped',
    'wallbox_error',
  ]);
});

test('a poll publishes the states and fires the transition events', async () => {
  const fake = installFakeWallbox();
  const gladys = createFakeGladys();
  const ids = gladys.externalIds('wallbox', 'unit-1');
  await wallbox.onPoll(gladys, config);
  assert.equal(gladys.fake.lastState(ids.feature('power')), 7000);
  assert.equal(gladys.fake.lastState(ids.feature('charge-on')), 1);
  assert.equal(gladys.fake.lastState(ids.feature('max-current')), 16);
  assert.equal(gladys.fake.lastState(ids.feature('voltage-l2')), 231);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read fires nothing');

  fake.registers.input[0] = 4; // charging stops, vehicle stays
  fake.registers.input[9] = 0;
  await wallbox.onPoll(gladys, config);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    ['charging_stopped'],
  );
  assert.deepEqual(gladys.fake.sceneEvents[0].data, {
    device: ids.device,
    state: 'B1',
    power: 0,
  });
});

test('an unconfigured host throws so the poll is retried', async () => {
  useClientFactory(); // the real factory refuses an empty host before any socket
  const gladys = createFakeGladys();
  await assert.rejects(wallbox.onPoll(gladys, normalizeConfig()), /not configured/);
});

test('onSetValue writes the remote lock and the current limit', async () => {
  const fake = installFakeWallbox();
  const gladys = createFakeGladys();
  const ids = gladys.externalIds('wallbox', 'unit-1');
  await wallbox.onSetValue(gladys, {
    feature: { external_id: ids.feature('charge-on') },
    value: 0,
    config,
  });
  await wallbox.onSetValue(gladys, {
    feature: { external_id: ids.feature('max-current') },
    value: 10,
    config,
  });
  assert.deepEqual(fake.writes, [
    { address: 259, value: 0 },
    { address: 261, value: 100 },
  ]);
  assert.equal(gladys.fake.lastState(ids.feature('charge-on')), 0);
  assert.equal(gladys.fake.lastState(ids.feature('max-current')), 10);
});

test('a current outside 6-16 A is refused without writing', async () => {
  const fake = installFakeWallbox();
  const gladys = createFakeGladys();
  const ids = gladys.externalIds('wallbox', 'unit-1');
  for (const value of [5, 17]) {
    await assert.rejects(
      wallbox.onSetValue(gladys, {
        feature: { external_id: ids.feature('max-current') },
        value,
        config,
      }),
      RangeError,
    );
  }
  assert.equal(fake.writes.length, 0);
  await assert.rejects(
    wallbox.onSetValue(gladys, {
      feature: { external_id: ids.feature('power') },
      value: 1,
      config,
    }),
    /not controllable/,
  );
});

test('the test_connection action reports the state in four languages', async () => {
  installFakeWallbox();
  const message = await wallbox.actions.test_connection(createFakeGladys(), { config });
  for (const lang of ['en', 'fr', 'de', 'es']) assert.match(message[lang], /C1/);
});

test('the poller reads at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  installFakeWallbox();
  const gladys = createFakeGladys();
  const pollDevice = createPoller();
  const device = { external_id: wallbox.deviceExternalId(gladys, config) };
  const everyFiveMinutes = { ...config, poll_frequency: 300 };

  assert.equal(await pollDevice(gladys, device, everyFiveMinutes), true);
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(await pollDevice(gladys, device, everyFiveMinutes), false);
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES * 4 - 50);
  assert.equal(await pollDevice(gladys, device, everyFiveMinutes), true);
});
