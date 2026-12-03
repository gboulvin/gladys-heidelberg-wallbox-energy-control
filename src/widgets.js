// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): declarative content rendered by the
// Gladys core. Check it with `validateWidgetContent` (see test/widgets.test.js).
// Each entry exposes get(gladys, { settings, language, units, config }) and
// optionally action(gladys, { actionKey, params, settings, config }).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { getLastStatus, setChargingEnabled, wallbox } from './devices/wallbox.js';

const logger = createLogger({ name: 'widgets' });

export const WALLBOX_STATUS_WIDGET = 'wallbox_status';

const ACTIONS = { ALLOW: 'allow_charging', PAUSE: 'pause_charging' };

const text = (en, fr, de, es) => ({ en, fr, de, es });

const STATE_LABEL = {
  charging: text('Charging', 'En charge', 'Lädt', 'Cargando'),
  plugged: text(
    'Vehicle connected',
    'Véhicule branché',
    'Fahrzeug verbunden',
    'Vehículo conectado',
  ),
  idle: text(
    'Waiting for a vehicle',
    'En attente de véhicule',
    'Wartet auf Fahrzeug',
    'Esperando vehículo',
  ),
  error: text('Error', 'Erreur', 'Fehler', 'Error'),
  unknown: text('Unknown', 'Inconnu', 'Unbekannt', 'Desconocido'),
};

function stateRow(status) {
  if (!status) {
    return { value: STATE_LABEL.unknown, color: WIDGET_COLORS.NEUTRAL };
  }
  if (status.error) return { value: STATE_LABEL.error, color: WIDGET_COLORS.DANGER };
  if (status.charging) return { value: STATE_LABEL.charging, color: WIDGET_COLORS.SUCCESS };
  if (status.plugged) return { value: STATE_LABEL.plugged, color: WIDGET_COLORS.INFO };
  return { value: STATE_LABEL.idle, color: WIDGET_COLORS.NEUTRAL };
}

const featureId = (gladys, config, suffix) =>
  wallbox.buildDevice(gladys, config).features.find((f) => f.external_id.endsWith(`:${suffix}`))
    .external_id;

export const WIDGETS = {
  [WALLBOX_STATUS_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${WALLBOX_STATUS_WIDGET}`);
      const status = getLastStatus();
      const enabled = status?.chargingEnabled;
      return {
        // Computed rows follow the last poll, which nudges the widget; the TTL
        // is a safety net.
        ttl_seconds: 120,
        components: [
          // Live tiles, bound to the published device features.
          {
            type: 'value',
            label: text('Power', 'Puissance', 'Leistung', 'Potencia'),
            icon: 'zap',
            device_feature: featureId(gladys, config, 'power'),
          },
          {
            type: 'value',
            label: text('Total energy', 'Énergie totale', 'Gesamtenergie', 'Energía total'),
            icon: 'battery-charging',
            device_feature: featureId(gladys, config, 'energy-total'),
          },
          {
            type: 'status',
            items: [
              {
                label: text('State', 'État', 'Zustand', 'Estado'),
                icon: 'car',
                ...stateRow(status),
              },
              {
                label: text('Charging', 'Recharge', 'Laden', 'Carga'),
                icon: 'power',
                value:
                  enabled === undefined
                    ? STATE_LABEL.unknown
                    : enabled
                      ? text('Allowed', 'Autorisée', 'Erlaubt', 'Permitida')
                      : text('Paused', 'En pause', 'Pausiert', 'Pausada'),
                color:
                  enabled === undefined
                    ? WIDGET_COLORS.NEUTRAL
                    : enabled
                      ? WIDGET_COLORS.SUCCESS
                      : WIDGET_COLORS.WARNING,
              },
              {
                label: text(
                  'Maximum current',
                  'Courant maximal',
                  'Maximalstrom',
                  'Corriente máxima',
                ),
                icon: 'gauge',
                value: status?.maxCurrent ? `${status.maxCurrent} A` : '-',
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
          // `params` are declared here and sent back as-is.
          {
            type: 'button',
            label: text(
              'Allow charging',
              'Autoriser la charge',
              'Laden erlauben',
              'Permitir la carga',
            ),
            icon: 'play',
            style: 'primary',
            action: { key: ACTIONS.ALLOW },
          },
          {
            type: 'button',
            label: text('Pause charging', 'Mettre en pause', 'Laden pausieren', 'Pausar la carga'),
            icon: 'pause',
            style: 'secondary',
            action: { key: ACTIONS.PAUSE },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${WALLBOX_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.ALLOW) {
        await setChargingEnabled(gladys, config, true);
        return text(
          'Charging allowed.',
          'Recharge autorisée.',
          'Laden erlaubt.',
          'Carga permitida.',
        );
      }
      if (actionKey === ACTIONS.PAUSE) {
        await setChargingEnabled(gladys, config, false);
        return text('Charging paused.', 'Recharge en pause.', 'Laden pausiert.', 'Carga pausada.');
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Ask the core to re-pull every widget now instead of waiting for the TTL
 * (fire-and-forget, rate-limited core-side, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
