import { useClientFactory } from '../src/devices/wallbox.js';
import { ModbusClient } from '../src/modbus.js';

// Registers of a wallbox charging a vehicle at 7 kW (5..18 input, 259..261 holding).
export function chargingRegisters() {
  return {
    input: [6, 100, 101, 102, 385, 230, 231, 232, 1, 7000, 0, 1500, 1, 57920],
    holding: [1, 0, 160],
  };
}

/**
 * Install a fake wallbox behind the Modbus client. `registers` is mutable:
 * change it between polls to simulate the wallbox moving on; `writes` records
 * the holding registers the code wrote.
 */
export function installFakeWallbox(registers = chargingRegisters()) {
  const writes = [];
  useClientFactory(
    () =>
      new ModbusClient({
        host: 'fake',
        exchange: async (request) => {
          const fn = request.readUInt8(7);
          const address = request.readUInt16BE(8);
          const value = request.readUInt16BE(10);
          if (fn === 0x06) {
            writes.push({ address, value });
            return Buffer.from(request);
          }
          const source = fn === 0x04 ? registers.input : registers.holding;
          const base = fn === 0x04 ? 5 : 259;
          const body = Buffer.alloc(value * 2);
          for (let i = 0; i < value; i += 1) {
            body.writeUInt16BE(source[address - base + i] ?? 0, i * 2);
          }
          const head = Buffer.alloc(9);
          request.copy(head, 0, 0, 2);
          head.writeUInt16BE(3 + body.length, 4);
          head.writeUInt8(request[6], 6);
          head.writeUInt8(fn, 7);
          head.writeUInt8(body.length, 8);
          return Buffer.concat([head, body]);
        },
      }),
  );
  return { registers, writes };
}
