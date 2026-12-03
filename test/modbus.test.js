import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FUNCTION, ModbusClient, buildRequest, parseResponse } from '../src/modbus.js';

// A canned wallbox: answers a read with the registers of `store`.
function fakeExchange(store, { exception } = {}) {
  return async (request) => {
    const fn = request.readUInt8(7);
    const address = request.readUInt16BE(8);
    const value = request.readUInt16BE(10);
    const header = Buffer.from(request.subarray(0, 8));
    if (exception) {
      header.writeUInt8(fn | 0x80, 7);
      return Buffer.concat([
        header.subarray(0, 4),
        Buffer.from([0, 3, request[6], fn | 0x80, exception]),
      ]);
    }
    if (fn === FUNCTION.WRITE_SINGLE) {
      store[address] = value;
      return Buffer.from(request);
    }
    const body = Buffer.alloc(value * 2);
    for (let i = 0; i < value; i += 1) body.writeUInt16BE(store[address + i] ?? 0, i * 2);
    const length = 3 + body.length;
    const head = Buffer.alloc(9);
    request.copy(head, 0, 0, 2);
    head.writeUInt16BE(length, 4);
    head.writeUInt8(request[6], 6);
    head.writeUInt8(fn, 7);
    head.writeUInt8(body.length, 8);
    return Buffer.concat([head, body]);
  };
}

test('buildRequest writes the MBAP header and the PDU', () => {
  const frame = buildRequest({
    transactionId: 1,
    unitId: 1,
    functionCode: FUNCTION.READ_INPUT,
    address: 5,
    value: 14,
  });
  assert.equal(frame.toString('hex'), '000100000006010400050 00e'.replace(' ', ''));
});

test('the client reads input and holding registers', async () => {
  const store = { 5: 6, 6: 100, 259: 1, 261: 160 };
  const client = new ModbusClient({ host: 'x', exchange: fakeExchange(store) });
  assert.deepEqual(await client.readInputRegisters(5, 2), [6, 100]);
  assert.deepEqual(await client.readHoldingRegisters(259, 3), [1, 0, 160]);
});

test('the client writes a single register', async () => {
  const store = {};
  const client = new ModbusClient({ host: 'x', exchange: fakeExchange(store) });
  assert.equal(await client.writeSingleRegister(261, 100), 100);
  assert.equal(store[261], 100);
});

test('a Modbus exception becomes an error', async () => {
  const client = new ModbusClient({ host: 'x', exchange: fakeExchange({}, { exception: 2 }) });
  await assert.rejects(client.readInputRegisters(5, 1), /exception code 2/);
});

test('invalid counts and values are refused before any exchange', async () => {
  const client = new ModbusClient({
    host: 'x',
    exchange: async () => assert.fail('no frame should be sent'),
  });
  await assert.rejects(client.readInputRegisters(5, 0), RangeError);
  await assert.rejects(client.readHoldingRegisters(5, 126), RangeError);
  await assert.rejects(async () => client.writeSingleRegister(261, 70000), RangeError);
});

test('parseResponse refuses a wrong transaction, a wrong unit and short frames', () => {
  const expected = { transactionId: 1, unitId: 1, functionCode: FUNCTION.READ_INPUT };
  const good = Buffer.from('0001000000050104020006'.replace(/(..)/g, '$1'), 'hex');
  assert.deepEqual(
    parseResponse(Buffer.from('00010000000501040200 06'.replace(' ', ''), 'hex'), expected),
    [6],
  );
  assert.throws(() => parseResponse(good, { ...expected, transactionId: 2 }), /transaction/);
  assert.throws(() => parseResponse(good, { ...expected, unitId: 2 }), /another unit/);
  assert.throws(() => parseResponse(good.subarray(0, 5), expected), /too short/);
});
