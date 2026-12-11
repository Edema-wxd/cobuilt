import { EventEmitter } from 'node:events';
import type Redis from 'ioredis';
import { checkRedis, waitUntilReady } from '@/lib/redis';

/** Just enough of an ioredis client: a status, its events and PING. */
class FakeClient extends EventEmitter {
  status = 'connecting';
  ping = jest.fn(() => Promise.resolve('PONG'));

  becomeReady(): void {
    this.status = 'ready';
    this.emit('ready');
  }
}

const asRedis = (client: FakeClient) => client as unknown as Redis;

describe('Redis health check', () => {
  it('is healthy straight away when already connected', async () => {
    const client = new FakeClient();
    client.status = 'ready';
    await expect(checkRedis(asRedis(client))).resolves.toBe(true);
    expect(client.ping).toHaveBeenCalledTimes(1);
  });

  it('waits for a connection that is still opening, as on a cold start', async () => {
    const client = new FakeClient();
    setTimeout(() => client.becomeReady(), 20);
    await expect(checkRedis(asRedis(client))).resolves.toBe(true);
  });

  it('gives up when the connection does not open in time', async () => {
    const client = new FakeClient();
    client.status = 'reconnecting';
    await expect(waitUntilReady(asRedis(client), 30)).resolves.toBe(false);
    expect(client.listenerCount('ready')).toBe(0);
    expect(client.listenerCount('end')).toBe(0);
  });

  it('does not wait on a client that will never connect', async () => {
    for (const status of ['wait', 'end']) {
      const client = new FakeClient();
      client.status = status;
      const started = Date.now();
      await expect(checkRedis(asRedis(client))).resolves.toBe(false);
      expect(Date.now() - started).toBeLessThan(50);
      expect(client.ping).not.toHaveBeenCalled();
    }
  });

  it('reports down when the connection closes while waiting', async () => {
    const client = new FakeClient();
    setTimeout(() => {
      client.status = 'end';
      client.emit('end');
    }, 10);
    await expect(waitUntilReady(asRedis(client), 1_000)).resolves.toBe(false);
  });

  it('reports down when PING fails', async () => {
    const client = new FakeClient();
    client.status = 'ready';
    client.ping.mockRejectedValueOnce(new Error('socket closed'));
    await expect(checkRedis(asRedis(client))).resolves.toBe(false);
  });
});
