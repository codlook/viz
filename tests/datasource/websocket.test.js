import { assert, test } from "../harness.js";
import ws, { mergeRows, messageRows, socketUrl } from "../../src/datasource/websocket.js";

/** A controllable in-memory WebSocket. */
class FakeSocket extends EventTarget {
  /** @type {FakeSocket[]} */
  static instances = [];
  /** @param {string} url @param {string|string[]} [protocols] */
  constructor(url, protocols) {
    super();
    this.url = url;
    this.protocols = protocols;
    this.readyState = 0;
    /** @type {string[]} */
    this.sent = [];
    FakeSocket.instances.push(this);
  }
  open() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  /** @param {unknown} data */
  message(data) {
    this.dispatchEvent(
      new MessageEvent("message", { data: typeof data === "string" ? data : JSON.stringify(data) }),
    );
  }
  /** @param {string} data */
  send(data) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
  fail() {
    this.dispatchEvent(new Event("error"));
    this.close();
  }
}
const tick = () => new Promise((r) => setTimeout(r, 5));
/** @param {Record<string, unknown>} [extra] */
const ctxWith = (extra = {}) => /** @type {any} */ ({
  options: { webSocket: FakeSocket, baseUrl: "https://app.test/", ...extra },
  events: { emit() {} },
});

test("socketUrl: ws/wss pass, http(s) upgraded, unsafe rejected", () => {
  assert.equal(socketUrl("wss://x.test/live"), "wss://x.test/live");
  assert.equal(socketUrl("https://x.test/live"), "wss://x.test/live");
  assert.equal(socketUrl("/ws/ticks", "http://localhost:4173/"), "ws://localhost:4173/ws/ticks");
  assert.throws(() => socketUrl("javascript:alert(1)"), /not allowed/);
  assert.throws(() => socketUrl("ftp://x/y"), /not allowed/);
});

test("mergeRows: append with maxRows, replace, upsert by key", () => {
  assert.deepEqual(mergeRows([{ a: 1 }, { a: 2 }], [{ a: 3 }], { mode: "append", maxRows: 2 }), [{
    a: 2,
  }, { a: 3 }]);
  assert.deepEqual(mergeRows([{ a: 1 }], [{ a: 9 }], { mode: "replace", maxRows: 10 }), [{ a: 9 }]);
  assert.deepEqual(
    mergeRows([{ id: 1, p: 1 }, { id: 2, p: 2 }], [{ id: 2, p: 5 }, { id: 3, p: 3 }], {
      mode: "upsert",
      key: "id",
      maxRows: 10,
    }),
    [{ id: 1, p: 1 }, { id: 2, p: 5 }, { id: 3, p: 3 }],
  );
});

test("messageRows: arrays, wrapped objects, single objects, event filter, bad JSON", () => {
  assert.deepEqual(messageRows('[{"a":1}]', {}, {}), [{ a: 1 }]);
  assert.deepEqual(messageRows({ rows: [{ a: 2 }] }, {}, {}), [{ a: 2 }]);
  assert.deepEqual(messageRows({ a: 3 }, {}, {}), [{ a: 3 }]);
  assert.deepEqual(
    messageRows({ event: "ping" }, { eventField: "event", eventFilter: "tick" }, {}),
    [],
  );
  assert.deepEqual(
    messageRows({ event: "tick", payload: { items: [{ p: 1 }] } }, {
      eventField: "event",
      eventFilter: ["tick"],
      mapping: { items: "payload.items" },
    }, {}),
    [{ p: 1 }],
  );
  assert.throws(() => messageRows("{oops", {}, {}), /not valid JSON/);
});

test("websocket: fetch returns initial rows; subscribe streams, batches, sends hello, unsubscribes", async () => {
  FakeSocket.instances = [];
  const spec = {
    type: "websocket",
    url: "/ws/ticks",
    initial: [{ s: "A", p: 1 }],
    mode: "upsert",
    key: "s",
    send: { subscribe: ["A", "B"] },
    throttle: 0,
  };
  const first = await ws.fetch({ spec, scope: {}, ctx: ctxWith() });
  assert.deepEqual(first.rows, [{ s: "A", p: 1 }]);
  /** @type {any[]} */
  const updates = [];
  /** @type {unknown[]} */
  const errors = [];
  const stop = /** @type {NonNullable<typeof ws.subscribe>} */ (ws.subscribe)(
    { spec, scope: {}, ctx: ctxWith() },
    (r) => updates.push(r),
    (e) => errors.push(e),
  );
  const sock = FakeSocket.instances[0];
  assert.equal(sock.url, "wss://app.test/ws/ticks");
  sock.open();
  assert.deepEqual(JSON.parse(sock.sent[0]), { subscribe: ["A", "B"] });
  sock.message({ s: "B", p: 2 });
  sock.message({ s: "A", p: 3 });
  assert.equal(updates.length, 2);
  assert.deepEqual(updates[1].rows, [{ s: "A", p: 3 }, { s: "B", p: 2 }]);
  assert.equal(updates[1].live, true);
  sock.message("not json");
  assert.equal(errors.length, 1);
  stop();
  assert.equal(sock.readyState, 3);
  sock.message({ s: "C", p: 1 });
  assert.equal(updates.length, 2, "no updates after unsubscribe");
});

test("websocket: throttle batches messages; reconnects with back-off after close", async () => {
  FakeSocket.instances = [];
  const spec = {
    type: "websocket",
    url: "wss://live.test/x",
    throttle: 10,
    reconnect: { delay: 5, factor: 2, maxDelay: 50, attempts: 3 },
  };
  /** @type {any[]} */
  const updates = [];
  const stop = /** @type {NonNullable<typeof ws.subscribe>} */ (ws.subscribe)(
    { spec, scope: {}, ctx: ctxWith() },
    (r) => updates.push(r),
    () => {},
  );
  const s1 = FakeSocket.instances[0];
  s1.open();
  s1.message({ a: 1 });
  s1.message({ a: 2 });
  assert.equal(updates.length, 0, "batched");
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(updates.length, 1);
  assert.equal(updates[0].rows.length, 2);
  s1.fail();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(FakeSocket.instances.length, 2, "reconnected after delay");
  const s2 = FakeSocket.instances[1];
  s2.open();
  s2.message({ a: 3 });
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(updates[1].rows.length, 3, "rows survive a reconnect");
  stop();
  await tick();
  s2.close();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(FakeSocket.instances.length, 2, "no reconnect after unsubscribe");
});
