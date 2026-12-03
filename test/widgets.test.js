import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { resetState, wallbox } from '../src/devices/wallbox.js';
import { WALLBOX_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { installFakeWallbox } from './helpers.js';

const gladys = createFakeGladys();
const config = normalizeConfig({ host: '192.168.1.50' });
const widget = WIDGETS[WALLBOX_STATUS_WIDGET];

const getContent = () =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config });

beforeEach(() => resetState());

test('the content is valid before the first read and after one', async () => {
  assert.deepEqual(validateWidgetContent(await getContent()), []);
  installFakeWallbox();
  await wallbox.onPoll(createFakeGladys(), config);
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.equal(status.items[0].color, 'success', 'a charging wallbox is green');
  assert.equal(status.items[2].value, '16 A');
});

test('the live tiles reference features the integration publishes', async () => {
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, config).flatMap((device) =>
      device.features.map((feature) => feature.external_id),
    ),
  );
  const tiles = (await getContent()).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) assert.ok(featureIds.has(tile.device_feature));
});

test('every button acts on the wallbox and answers a short toast in four languages', async () => {
  const fake = installFakeWallbox();
  const buttons = (await getContent()).components.filter((c) => c.type === 'button');
  assert.equal(buttons.length, 2);
  for (const { action } of buttons) {
    const message = await widget.action(createFakeGladys(), {
      actionKey: action.key,
      params: action.params ?? {},
      settings: {},
      config,
    });
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(message[lang] && message[lang].length <= 200);
    }
  }
  assert.deepEqual(
    fake.writes.map((write) => write.value),
    [1, 0],
  );
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
