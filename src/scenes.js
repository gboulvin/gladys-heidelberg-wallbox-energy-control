// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the action `key`.
// index.js registers each with `gladys.onSceneAction(key, ...)`.
//   - `fields` arrive resolved and validated by the core;
//   - resolve an object of the declared scalar `outputs`;
//   - throwing fails THIS action only (the scene continues);
//   - never fire a scene event as a consequence of an action received here.
// The scene TRIGGERS are fired by the device, see src/devices/wallbox.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { refreshStatus, setChargingEnabled, setMaxCurrent } from './devices/wallbox.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async set_charging_enabled(gladys, { fields, config }) {
    logger.info(`Scene action set_charging_enabled <- ${fields.enabled}`);
    const enabled = await setChargingEnabled(gladys, config, fields.enabled === true);
    return { charging_enabled: enabled };
  },

  async set_max_current(gladys, { fields, config }) {
    logger.info(`Scene action set_max_current <- ${fields.current}`);
    return { current: await setMaxCurrent(gladys, config, fields.current) };
  },

  async refresh_status(gladys, { config }) {
    const status = await refreshStatus(gladys, config);
    return { power: status.power, charging: status.charging, plugged: status.plugged };
  },
};
