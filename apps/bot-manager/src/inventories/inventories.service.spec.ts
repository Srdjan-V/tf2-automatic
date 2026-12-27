import {
  InventoriesService,
  INVENTORY_EXPIRE_TIME,
} from './inventories.service';
import { pack } from 'msgpackr';
import SteamID from 'steamid';
import { mock } from '@tf2-automatic/testing';

jest.mock('@tf2-automatic/locking', () => ({
  LockDuration: { SHORT: 1 },
  Locker: class {
    using(_keys: string[], _d: number, fn: (s: unknown) => unknown) {
      return fn({ aborted: false });
    }
  },
}));

jest.mock('@tf2-automatic/queue', () => ({
  QueueManagerWithEvents: class {},
  CustomWorkerHost: class {
    logger = { debug: jest.fn() };
  },
  bullWorkerSettings: {},
  selectBot: jest.fn(),
  botAttemptErrorHandler: jest.fn(),
  errorToEvent: jest.fn(),
  CustomUnrecoverableError: class {},
}));

const item = (assetid: string) => ({
  assetid,
  id: assetid,
  appid: 440,
  contextid: '2',
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Priv = any;

describe('InventoriesService', () => {
  let service: InventoriesService;
  let redis: ReturnType<typeof mock.createMemoryRedis>;

  const ours = new SteamID('76561198000000001').getSteamID64();
  const theirs = new SteamID('76561198000000002').getSteamID64();
  const keyOf = (steamid64: string) => `inventory:${steamid64}:440:2`;

  beforeEach(() => {
    redis = mock.createMemoryRedis();
    service = new InventoriesService(
      { getOrThrow: () => redis.redis } as never,
      {} as never,
      {} as never,
      {} as never,
      { publishEvent: jest.fn() } as never,
      {} as never,
    );
  });

  it.each([
    [undefined, 240000],
    [{ maxTime: 10000 }, 10000],
  ])('fetches with retry options %j', async (retry, maxTime) => {
    const addJob = jest.fn().mockResolvedValue({ id: 'job' });
    (service as Priv).queueManager = { addJob, waitUntilFinished: jest.fn() };
    (service as Priv).getInventoryFromCache = jest.fn().mockResolvedValue({});

    await service.fetchInventory(new SteamID(theirs), 440, '2', {
      useCache: false,
      tradableOnly: false,
      retry,
    });

    const [, , data, options] = addJob.mock.calls[0];
    expect(data.ttl).toBe(INVENTORY_EXPIRE_TIME);
    expect(options.retry).toEqual({ maxTime });
    expect((service as Priv).getInventoryFromCache).toHaveBeenCalledTimes(1);
    expect((service as Priv).getInventoryFromCache).toHaveBeenCalledWith(
      expect.anything(),
      440,
      '2',
      false,
    );
  });

  const exchangeEvent = (details: object) =>
    ({
      metadata: { steamid64: ours },
      data: {
        offer: { partner: theirs },
        details: { receivedItems: [], sentItems: [], ...details },
      },
    }) as never;

  it('removes the old assetid from the sender when an item moves', async () => {
    // Item received by us, so the old id lived in the partner's inventory
    redis.hashes.set(keyOf(theirs), new Map([['item:1', pack(item('1'))]]));
    redis.hashes.set(keyOf(ours), new Map());

    await (service as Priv).handleAddInventoryItems(
      exchangeEvent({ receivedItems: [{ ...item('1'), new_assetid: '2' }] }),
    );

    expect(redis.hashes.get(keyOf(theirs))?.has('item:1')).toBe(false);
    expect(redis.hashes.get(keyOf(ours))?.has('item:2')).toBe(true);
  });

  it('removes the traded assetid from the receiver on rollback', async () => {
    // We received item 1 as 2, then it was rolled back to the partner as 3
    redis.hashes.set(keyOf(ours), new Map([['item:2', pack(item('2'))]]));
    redis.hashes.set(keyOf(theirs), new Map());

    await (service as Priv).handleAddInventoryItems(
      exchangeEvent({
        receivedItems: [
          { ...item('1'), new_assetid: '2', rollback_new_assetid: '3' },
        ],
      }),
    );

    expect(redis.hashes.get(keyOf(ours))?.has('item:2')).toBe(false);
    expect(redis.hashes.get(keyOf(theirs))?.has('item:3')).toBe(true);
  });
});
