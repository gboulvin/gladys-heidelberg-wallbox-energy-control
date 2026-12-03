// -----------------------------------------------------------------------------
// Device type: HEIDELBERG ENERGY CONTROL wallbox, read and driven over Modbus.
//
// Register map (Heidelberg "Energy Control" Modbus specification, layout v1.x):
//   input registers   (read only)
//     5        charging state (see CHARGING_STATE)
//     6-8      current L1..L3, 0.1 A
//     9        PCB temperature, 0.1 °C
//     10-12    voltage L1..L3, V
//     13       external lock input (1 = unlocked)
//     14       total power, W
//     15-16    energy since power-on, Wh (32 bits, high word first)
//     17-18    energy since installation, Wh (32 bits, high word first)
//   holding registers (read / write)
//     259      remote lock: 0 = charging locked, 1 = charging allowed
//     261      maximum current command, 0.1 A (0 or 60 to 160)
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { ModbusClient } from '../modbus.js';

const DEVICE_TYPE = 'wallbox';
const logger = createLogger({ name: DEVICE_TYPE });

// Stable platform id: the host is a setting (it can change), the Modbus unit
// is what identifies the wallbox on its bus.
const platformId = (config) => `unit-${config.unit_id}`;

export const REGISTERS = {
  CHARGING_STATE: 5, // first of the input block read by a poll
  INPUT_COUNT: 14, // registers 5 to 18
  REMOTE_LOCK: 259,
  MAX_CURRENT: 261,
  HOLDING_COUNT: 3, // registers 259 to 261
};

export const MIN_CURRENT_A = 6;
export const MAX_CURRENT_A = 16;

// Charging state register: names kept stable, they are values of the scene
// trigger variable `state`.
const CHARGING_STATE = {
  2: 'A1',
  3: 'A2',
  4: 'B1',
  5: 'B2',
  6: 'C1',
  7: 'C2',
  8: 'derating',
  9: 'E',
  10: 'F',
  11: 'error',
};

const FEATURE = {
  CHARGE_ON: 'charge-on',
  MAX_CURRENT: 'max-current',
  PLUGGED: 'plugged',
  CHARGING: 'charging',
  POWER: 'power',
  ENERGY: 'energy-total',
  TEMPERATURE: 'temperature',
  current: (phase) => `current-l${phase}`,
  voltage: (phase) => `voltage-l${phase}`,
};

const PHASES = [1, 2, 3];

// Scene triggers fired on a transition between two polls.
export const SCENE_TRIGGER = {
  VEHICLE_CONNECTED: 'vehicle_connected',
  VEHICLE_DISCONNECTED: 'vehicle_disconnected',
  CHARGING_STARTED: 'charging_started',
  CHARGING_STOPPED: 'charging_stopped',
  WALLBOX_ERROR: 'wallbox_error',
};

const u32 = (high, low) => high * 65536 + low;

/**
 * Decode the raw registers read by a poll into a status object.
 * @param {number[]} input registers 5 to 18
 * @param {number[]} holding registers 259 to 261
 */
export function decodeStatus(input, holding) {
  const code = input[0];
  const state = CHARGING_STATE[code] ?? 'unknown';
  const maxCurrentRaw = holding[REGISTERS.MAX_CURRENT - REGISTERS.REMOTE_LOCK];
  return {
    state,
    stateCode: code,
    // B1 to C2 + derating: a vehicle is connected; E, F and error are faults.
    plugged: code >= 4 && code <= 8,
    charging: code >= 6 && code <= 8,
    error: code >= 9,
    currents: [input[1], input[2], input[3]].map((v) => v / 10),
    temperature: input[4] / 10,
    voltages: [input[5], input[6], input[7]],
    externalUnlocked: input[8] === 1,
    power: input[9],
    energySinceStartKwh: u32(input[10], input[11]) / 1000,
    energyTotalKwh: Math.round(u32(input[12], input[13]) / 1000),
    chargingEnabled: holding[0] === 1,
    // 0 means "no limit set": the hardware limit applies.
    maxCurrent: maxCurrentRaw === 0 ? null : maxCurrentRaw / 10,
  };
}

function createClient(config) {
  if (!config.host) {
    throw new Error('The wallbox address is not configured');
  }
  return new ModbusClient({ host: config.host, port: config.port, unitId: config.unit_id });
}

// Client factory, replaceable by the tests so that nothing opens a socket.
let clientFactory = createClient;
export function useClientFactory(factory = createClient) {
  clientFactory = factory;
}

// Last status read, for the widget and to detect the transitions.
let lastStatus = null;
export const getLastStatus = () => lastStatus;
export function resetState() {
  lastStatus = null;
}

/** Read the wallbox. */
export async function readStatus(config, client = clientFactory(config)) {
  const input = await client.readInputRegisters(REGISTERS.CHARGING_STATE, REGISTERS.INPUT_COUNT);
  const holding = await client.readHoldingRegisters(REGISTERS.REMOTE_LOCK, REGISTERS.HOLDING_COUNT);
  return decodeStatus(input, holding);
}

const TRANSITIONS = [
  [SCENE_TRIGGER.VEHICLE_CONNECTED, (prev, cur) => !prev.plugged && cur.plugged],
  [SCENE_TRIGGER.VEHICLE_DISCONNECTED, (prev, cur) => prev.plugged && !cur.plugged],
  [SCENE_TRIGGER.CHARGING_STARTED, (prev, cur) => !prev.charging && cur.charging],
  [SCENE_TRIGGER.CHARGING_STOPPED, (prev, cur) => prev.charging && !cur.charging],
  [SCENE_TRIGGER.WALLBOX_ERROR, (prev, cur) => !prev.error && cur.error],
];

/** Scene trigger keys fired between two statuses (none on the first read). */
export function detectEvents(previous, current) {
  if (!previous) return [];
  return TRANSITIONS.filter(([, changed]) => changed(previous, current)).map(([key]) => key);
}

function featureStates(ids, status) {
  const states = [
    [FEATURE.CHARGE_ON, status.chargingEnabled ? 1 : 0],
    [FEATURE.PLUGGED, status.plugged ? 1 : 0],
    [FEATURE.CHARGING, status.charging ? 1 : 0],
    [FEATURE.POWER, status.power],
    [FEATURE.ENERGY, status.energyTotalKwh],
    [FEATURE.TEMPERATURE, status.temperature],
  ];
  PHASES.forEach((phase, i) => {
    states.push([FEATURE.current(phase), status.currents[i]]);
    states.push([FEATURE.voltage(phase), status.voltages[i]]);
  });
  if (status.maxCurrent !== null) {
    states.push([FEATURE.MAX_CURRENT, status.maxCurrent]);
  }
  return states.map(([key, state]) => ({
    device_feature_external_id: ids.feature(key),
    state,
  }));
}

/**
 * Read the wallbox, publish its states and fire the scene triggers.
 * Shared by the poll, the refresh scene action and the test-connection action.
 */
export async function refreshStatus(gladys, config) {
  const status = await readStatus(config);
  const ids = gladys.externalIds(DEVICE_TYPE, platformId(config));
  const previous = lastStatus;
  lastStatus = status;
  await gladys.publishChangedStates(featureStates(ids, status), {
    heartbeat: 30 * 60 * 1000,
  });
  // One event per transition, never one per poll (300 events/minute limit).
  // `data` is flat; only the declared `fields` and `variables` keys are kept.
  for (const key of detectEvents(previous, status)) {
    logger.info(`Scene event ${key}`);
    await gladys.publishSceneEvent(key, {
      device: ids.device,
      state: status.state,
      power: status.power,
    });
  }
  gladys.requestWidgetRefresh('wallbox_status');
  return status;
}

/** Allow or lock charging (remote lock register). */
export async function setChargingEnabled(gladys, config, enabled) {
  const ids = gladys.externalIds(DEVICE_TYPE, platformId(config));
  await clientFactory(config).writeSingleRegister(REGISTERS.REMOTE_LOCK, enabled ? 1 : 0);
  if (lastStatus) lastStatus = { ...lastStatus, chargingEnabled: enabled };
  await gladys.publishState(ids.feature(FEATURE.CHARGE_ON), enabled ? 1 : 0);
  gladys.requestWidgetRefresh('wallbox_status');
  return enabled;
}

/** Set the maximum charging current, in whole amperes (6 to 16 A). */
export async function setMaxCurrent(gladys, config, amps) {
  const value = Math.round(Number(amps));
  if (!Number.isFinite(value) || value < MIN_CURRENT_A || value > MAX_CURRENT_A) {
    throw new RangeError(`The current must be between ${MIN_CURRENT_A} and ${MAX_CURRENT_A} A`);
  }
  const ids = gladys.externalIds(DEVICE_TYPE, platformId(config));
  await clientFactory(config).writeSingleRegister(REGISTERS.MAX_CURRENT, value * 10);
  if (lastStatus) lastStatus = { ...lastStatus, maxCurrent: value };
  await gladys.publishState(ids.feature(FEATURE.MAX_CURRENT), value);
  gladys.requestWidgetRefresh('wallbox_status');
  return value;
}

const feature = (ids, key, name, category, type, extra) => ({
  name,
  external_id: ids.feature(key),
  category,
  type,
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...extra,
});

const C = DEVICE_FEATURE_CATEGORIES;
const T = DEVICE_FEATURE_TYPES;
const U = DEVICE_FEATURE_UNITS;

export const wallbox = {
  key: DEVICE_TYPE,
  sceneTriggers: Object.values(SCENE_TRIGGER),

  deviceExternalId(gladys, config) {
    return gladys.externalIds(DEVICE_TYPE, platformId(config ?? { unit_id: 1 })).device;
  },

  buildDevice(gladys, config) {
    const ids = gladys.externalIds(DEVICE_TYPE, platformId(config));
    return {
      name: 'Heidelberg Energy Control',
      external_id: ids.device,
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        feature(
          ids,
          FEATURE.CHARGE_ON,
          'Charging allowed',
          C.ELECTRICAL_VEHICLE_CHARGE,
          T.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ON,
          {
            min: 0,
            max: 1,
            read_only: false,
            has_feedback: true,
          },
        ),
        feature(
          ids,
          FEATURE.MAX_CURRENT,
          'Maximum current',
          C.ELECTRICAL_VEHICLE_CHARGE,
          T.ELECTRICAL_VEHICLE_CHARGE.TARGET_CURRENT,
          {
            unit: U.AMPERE,
            min: MIN_CURRENT_A,
            max: MAX_CURRENT_A,
            read_only: false,
            has_feedback: true,
          },
        ),
        feature(
          ids,
          FEATURE.PLUGGED,
          'Vehicle connected',
          C.ELECTRICAL_VEHICLE_CHARGE,
          T.ELECTRICAL_VEHICLE_CHARGE.PLUGGED,
          {
            min: 0,
            max: 1,
          },
        ),
        feature(ids, FEATURE.CHARGING, 'Charging', C.ENERGY_SENSOR, T.ENERGY_SENSOR.BINARY, {
          min: 0,
          max: 1,
        }),
        feature(
          ids,
          FEATURE.POWER,
          'Charging power',
          C.ELECTRICAL_VEHICLE_CHARGE,
          T.ELECTRICAL_VEHICLE_CHARGE.CHARGE_POWER,
          {
            unit: U.WATT,
            min: 0,
            max: 22000,
          },
        ),
        feature(
          ids,
          FEATURE.ENERGY,
          'Total energy',
          C.ELECTRICAL_VEHICLE_CHARGE,
          T.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ENERGY_CONSUMPTION_TOTAL,
          {
            unit: U.KILOWATT_HOUR,
            min: 0,
            max: 10000000,
          },
        ),
        feature(ids, FEATURE.TEMPERATURE, 'Temperature', C.TEMPERATURE_SENSOR, T.SENSOR.DECIMAL, {
          unit: U.CELSIUS,
          min: -40,
          max: 150,
        }),
        ...PHASES.flatMap((phase) => [
          feature(
            ids,
            FEATURE.current(phase),
            `Current L${phase}`,
            C.ENERGY_SENSOR,
            T.ENERGY_SENSOR.CURRENT,
            {
              unit: U.AMPERE,
              min: 0,
              max: 32,
            },
          ),
          feature(
            ids,
            FEATURE.voltage(phase),
            `Voltage L${phase}`,
            C.ENERGY_SENSOR,
            T.ENERGY_SENSOR.VOLTAGE,
            {
              unit: U.VOLT,
              min: 0,
              max: 300,
            },
          ),
        ]),
      ],
    };
  },

  async onPoll(gladys, config) {
    await refreshStatus(gladys, config);
  },

  async onSetValue(gladys, { feature: target, value, config }) {
    if (target.external_id.endsWith(`:${FEATURE.CHARGE_ON}`)) {
      await setChargingEnabled(gladys, config, value === 1);
    } else if (target.external_id.endsWith(`:${FEATURE.MAX_CURRENT}`)) {
      await setMaxCurrent(gladys, config, value);
    } else {
      throw new Error(`Feature not controllable: ${target.external_id}`);
    }
  },

  actions: {
    // Button of the Configuration screen: read the wallbox once.
    async test_connection(gladys, { config }) {
      const status = await refreshStatus(gladys, config);
      return {
        en: `Connected: state ${status.state}, ${status.power} W.`,
        fr: `Connecté : état ${status.state}, ${status.power} W.`,
        de: `Verbunden: Zustand ${status.state}, ${status.power} W.`,
        es: `Conectado: estado ${status.state}, ${status.power} W.`,
      };
    },
  },
};
