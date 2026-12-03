// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json` (fetched with `gladys.getConfig()`,
// refreshed through `gladys.onConfigUpdated()`).
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or form strings.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (`host` has none: the user must give it).
export const DEFAULT_CONFIG = {
  port: 502, // standard Modbus TCP port
  unit_id: 1, // Modbus slave address of the wallbox (1 to 247)
  // Seconds between two reads. Gladys polls at most once a minute: slower
  // intervals are applied by skipping polls (see createPoller).
  poll_frequency: 60,
};

const toNumber = (value, fallback) => {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? number : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    host: typeof raw.host === 'string' ? raw.host.trim() : '',
    port: toNumber(raw.port, DEFAULT_CONFIG.port),
    unit_id: toNumber(raw.unit_id, DEFAULT_CONFIG.unit_id),
    poll_frequency: toNumber(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
  };
}
