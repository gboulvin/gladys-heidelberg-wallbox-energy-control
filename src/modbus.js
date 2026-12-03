// -----------------------------------------------------------------------------
// Minimal Modbus TCP client (no dependency: the SDK is the only one allowed).
//
// The Heidelberg Energy Control is a Modbus RTU (RS-485) device: it is reached
// over the local network through a Modbus TCP gateway (or a TCP-to-serial
// bridge) that forwards the frames to the wallbox. Only the three functions
// the wallbox needs are implemented: read holding (0x03), read input (0x04)
// and write single holding register (0x06).
//
// The transport is injectable (`exchange`), so the tests run against canned
// frames and never open a socket.
// -----------------------------------------------------------------------------

import net from 'node:net';

export const FUNCTION = { READ_HOLDING: 0x03, READ_INPUT: 0x04, WRITE_SINGLE: 0x06 };

// A read may ask for 125 registers at most (Modbus limit).
const MAX_REGISTERS = 125;
const MBAP_LENGTH = 6;

/**
 * Build a Modbus TCP request frame (MBAP header + PDU).
 * For the read functions `value` is the register count; for the write
 * function it is the value to write.
 */
export function buildRequest({ transactionId, unitId, functionCode, address, value }) {
  const frame = Buffer.alloc(12);
  frame.writeUInt16BE(transactionId & 0xffff, 0);
  frame.writeUInt16BE(0, 2); // protocol id: always 0
  frame.writeUInt16BE(6, 4); // bytes that follow: unit id + function + 4
  frame.writeUInt8(unitId, 6);
  frame.writeUInt8(functionCode, 7);
  frame.writeUInt16BE(address, 8);
  frame.writeUInt16BE(value, 10);
  return frame;
}

/**
 * Decode a response frame. Returns the registers (read functions) or the
 * written value (write function); throws on a malformed frame, a mismatched
 * transaction or a Modbus exception.
 */
export function parseResponse(frame, { transactionId, unitId, functionCode }) {
  if (frame.length < 9) {
    throw new Error('Modbus: response too short');
  }
  if (frame.readUInt16BE(0) !== (transactionId & 0xffff)) {
    throw new Error('Modbus: unexpected transaction id');
  }
  if (frame.readUInt8(6) !== unitId) {
    throw new Error('Modbus: response from another unit');
  }
  const received = frame.readUInt8(7);
  if (received === (functionCode | 0x80)) {
    throw new Error(`Modbus exception code ${frame.readUInt8(8)}`);
  }
  if (received !== functionCode) {
    throw new Error('Modbus: unexpected function code');
  }
  if (functionCode === FUNCTION.WRITE_SINGLE) {
    return frame.readUInt16BE(10);
  }
  const byteCount = frame.readUInt8(8);
  if (frame.length < 9 + byteCount || byteCount % 2 !== 0) {
    throw new Error('Modbus: truncated register data');
  }
  const registers = [];
  for (let i = 0; i < byteCount; i += 2) {
    registers.push(frame.readUInt16BE(9 + i));
  }
  return registers;
}

/** Default transport: one short-lived TCP connection per request. */
export function tcpExchange({ host, port, timeoutMs }) {
  return (request) =>
    new Promise((resolve, reject) => {
      const socket = net.connect({ host, port });
      const chunks = [];
      let received = 0;
      let settled = false;
      const finish = (err, frame) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (err) reject(err);
        else resolve(frame);
      };
      socket.setTimeout(timeoutMs, () =>
        finish(new Error(`Modbus: timeout after ${timeoutMs} ms`)),
      );
      socket.on('error', (err) => finish(err));
      socket.on('close', () => finish(new Error('Modbus: connection closed before the response')));
      socket.on('connect', () => socket.write(request));
      socket.on('data', (chunk) => {
        chunks.push(chunk);
        received += chunk.length;
        const buffer = Buffer.concat(chunks, received);
        // The MBAP length field tells when the frame is complete.
        if (buffer.length >= MBAP_LENGTH && buffer.length >= MBAP_LENGTH + buffer.readUInt16BE(4)) {
          finish(null, buffer);
        }
      });
    });
}

export class ModbusClient {
  /**
   * @param {{host: string, port?: number, unitId?: number, timeoutMs?: number,
   *   exchange?: (request: Buffer) => Promise<Buffer>}} options
   */
  constructor({ host, port = 502, unitId = 1, timeoutMs = 5000, exchange } = {}) {
    this.unitId = unitId;
    this.exchange = exchange ?? tcpExchange({ host, port, timeoutMs });
    this.transactionId = 0;
  }

  async #call(functionCode, address, value) {
    this.transactionId = (this.transactionId + 1) & 0xffff;
    const params = { transactionId: this.transactionId, unitId: this.unitId, functionCode };
    const response = await this.exchange(buildRequest({ ...params, address, value }));
    return parseResponse(response, params);
  }

  readInputRegisters(address, count) {
    return this.#read(FUNCTION.READ_INPUT, address, count);
  }

  readHoldingRegisters(address, count) {
    return this.#read(FUNCTION.READ_HOLDING, address, count);
  }

  async #read(functionCode, address, count) {
    if (!Number.isInteger(count) || count < 1 || count > MAX_REGISTERS) {
      throw new RangeError(`Modbus: invalid register count ${count}`);
    }
    const registers = await this.#call(functionCode, address, count);
    if (registers.length !== count) {
      throw new Error(`Modbus: expected ${count} registers, got ${registers.length}`);
    }
    return registers;
  }

  writeSingleRegister(address, value) {
    if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
      throw new RangeError(`Modbus: invalid register value ${value}`);
    }
    return this.#call(FUNCTION.WRITE_SINGLE, address, value);
  }
}
