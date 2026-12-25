import test from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_RELAY, RELAYS, relayReach, relayServer } from '../src/net.js';

const OPEN = 1, CONNECTING = 0, CLOSED = 3;

test('relay reach counts only the sockets that are actually open', () => {
  assert.deepEqual(relayReach({ a: { readyState: OPEN }, b: { readyState: OPEN } }),
    { total: RELAYS.length, open: 2 });
  assert.deepEqual(relayReach({ a: { readyState: OPEN }, b: { readyState: CONNECTING } }),
    { total: RELAYS.length, open: 1 });
});

test('a room still opening is not mistaken for a reachable one', () => {
  // Every relay mid-handshake reads as unreachable, which is why the caller
  // waits out a grace period before it tells the player anything is wrong.
  assert.equal(relayReach({ a: { readyState: CONNECTING }, b: { readyState: CONNECTING } }).open, 0);
  assert.equal(relayReach({ a: { readyState: CLOSED } }).open, 0);
});

test('reach survives the shapes trystero can hand back before it connects', () => {
  for (const sockets of [undefined, null, {}, { a: undefined }, { a: null }]) {
    assert.equal(relayReach(sockets).open, 0);
  }
});

test('the relay list is plural, so one dead relay is not one dead app', () => {
  // Matchmaking survives until the last relay stops answering.
  assert.ok(RELAYS.length >= 8, 'the relay pool has shrunk below a safe margin');
  assert.equal(new Set(RELAYS).size, RELAYS.length, 'a relay is listed twice');
  for (const url of RELAYS) assert.match(url, /^wss:\/\/[a-z0-9.-]+(\/\S*)?$/i);
});

test('no relay is ever dropped from the rendezvous list', () => {
  // A player on a cached older build still dials these. Removing one strands
  // them on a relay the newer build no longer joins, and the service worker
  // keeps old builds alive for a visit or two after a deploy. Add, never cut.
  // The one way out is a relay that refuses our notes, as offchain.pub does: nobody ever met there.
  const published = [
    'wss://relay.snort.social',
    'wss://nostr.sathoarder.com',
    'wss://nostr.vulpem.com',
    'wss://relay.primal.net',
    'wss://nostr.mom',
  ];
  for (const url of published) {
    assert.ok(RELAYS.includes(url), `${url} was removed; older builds still dial it`);
  }
});

test('two browsers recover if their initial hello packets are lost', async () => {
  const { joinMatchmaking } = await import('../src/net.js');
  const rooms = new Map();
  const withheld = new Set(['a', 'b']);
  function joinRoom(_config, roomId, id) {
    const handlers = new Map();
    const room = {
      onPeerJoin(handler) { this.join = handler; },
      onPeerLeave(handler) { this.leaveHandler = handler; },
      onPeerStream() {},
      makeAction(name) {
        return [(packet, target) => {
          if (name === 'hello' && withheld.has(id)) {
            withheld.delete(id);
            return;
          }
          for (const [peerId, other] of rooms) {
            if (peerId !== id && (!target || target === peerId))
              queueMicrotask(() => other.handlers.get(name)?.(packet, id));
          }
        }, handler => handlers.set(name, handler)];
      },
      leave() { rooms.delete(id); },
    };
    room.handlers = handlers;
    rooms.set(id, room);
    return room;
  }
  const a = joinMatchmaking('00000000-0000-4000-8000-000000000001', {
    joinRoom: (config, roomId) => joinRoom(config, roomId, 'a'), localId: 'a', helloIntervalMs: 10,
  });
  const b = joinMatchmaking('00000000-0000-4000-8000-000000000001', {
    joinRoom: (config, roomId) => joinRoom(config, roomId, 'b'), localId: 'b', helloIntervalMs: 10,
  });
  try {
    const outcomes = [];
    a.onMatch(info => outcomes.push(['a', info.color]));
    b.onMatch(info => outcomes.push(['b', info.color]));
    rooms.get('a').join('b');
    rooms.get('b').join('a');
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(a.matched, true);
    assert.equal(b.matched, true);
    assert.deepEqual(outcomes.sort(), [['a', 'white'], ['b', 'black']]);
  } finally {
    a.leave();
    b.leave();
  }
});


/** This page matched with peer "b", which answers through `peer(kind, payload)`. */
async function matched(getStats) {
  const { joinMatchmaking } = await import('../src/net.js');
  const handlers = new Map(), sent = [];
  const room = {
    onPeerJoin() {}, onPeerLeave() {}, onPeerStream() {}, leave() {},
    getPeers: () => ({ b: { getStats } }),
    makeAction: (name) => [(packet, to) => sent.push([name, packet, to]), (handler) => handlers.set(name, handler)],
  };
  const network = joinMatchmaking('00000000-0000-4000-8000-000000000001', { joinRoom: () => room, localId: 'a', helloIntervalMs: 1e6 });
  handlers.get('hello')({ v: 1, waiting: true }, 'b');
  handlers.get('accept')({ v: 1 }, 'b');
  assert.equal(network.matched, true);
  return { network, sent, peer: (kind, payload, from = 'b') => handlers.get(kind)(payload, from) };
}

test('preferences that arrive before the page is listening are not lost', async () => {
  const { network, peer } = await matched();
  try {
    const early = [], none = [];
    peer('prefs', { text: true });
    network.onPreferences((packet) => early.push(packet));
    await Promise.resolve();
    assert.deepEqual(early, [{ text: true }]);
    peer('prefs', { text: false });
    assert.deepEqual(early, [{ text: true }, { text: false }]);
    const other = await matched();
    other.network.onPreferences((packet) => none.push(packet));
    await Promise.resolve();
    other.network.leave();
    assert.deepEqual(none, [], 'nothing is invented when none arrived');
  } finally { network.leave(); }
});

test('only the opponent is heard, each channel by its own listeners', async () => {
  const { network, peer, sent } = await matched();
  try {
    const heard = [];
    network.onGame((value) => heard.push(['game', value]));
    network.onChat((value) => heard.push(['chat', value]));
    network.onControl((value) => heard.push(['control', value]));
    peer('game', 1); peer('chat', 2); peer('control', 3);
    peer('control', 4, 'stranger');
    assert.deepEqual(heard, [['game', 1], ['chat', 2], ['control', 3]]);
    network.sendControl({ kind: 'resign' });
    assert.deepEqual(sent.at(-1), ['control', { kind: 'resign' }, 'b']);
  } finally { network.leave(); }
});

test('the connection report reads the candidate pair in use', async () => {
  const stats = (...reports) => async () => new Map(reports.map((report) => [report.id, report]));
  const report = async (getStats) => {
    const { network } = await matched(getStats);
    try { return await network.connectionReport(); } finally { network.leave(); }
  };
  const direct = { id: 'direct', type: 'remote-candidate', candidateType: 'host' };
  const relay = { id: 'relay', type: 'remote-candidate', candidateType: 'relay' };
  const pair = (id, remoteCandidateId, more) => ({ id, type: 'candidate-pair', remoteCandidateId, currentRoundTripTime: 0.05, ...more });
  const inUse = { state: 'succeeded', nominated: true };
  assert.deepEqual(await report(stats(direct, relay, pair('p', 'direct', inUse))), { relayed: false, latency: 50 });
  assert.deepEqual(await report(stats(direct, relay, pair('p', 'relay', { selected: true }))), { relayed: true, latency: 50 });
  assert.deepEqual(await report(stats(direct, relay, pair('p', 'relay', inUse), pair('q', 'direct', { state: 'succeeded' }), pair('r', 'direct', { nominated: true }))),
    { relayed: true, latency: 50 }, 'a pair that only succeeded, or was only nominated, is not the one in use');
  assert.equal((await report(stats(direct, pair('p', 'direct', { ...inUse, currentRoundTripTime: undefined })))).latency, null);
  assert.equal(await report(stats(direct, { ...pair('p', 'direct'), state: 'waiting' })), null);
  assert.equal(await report(async () => { throw new Error('closed'); }), null);
});

test('the live site has a relay for networks that block direct links, and other hosts do not dial it', () => {
  for (const host of ['schness.com', 'www.schness.com']) assert.deepEqual(relayServer(host), { url: FALLBACK_RELAY, roomInUrl: true });
  for (const host of ['localhost', '192.168.1.20', 'deploy-preview-1--schness.netlify.app', 'notschness.com', 'schness.com.evil.example', undefined]) {
    assert.equal(relayServer(host), 'auto', String(host));
  }
});

test('a match with no direct link says it is relayed, and offers no voice', async () => {
  const { joinMatchmaking } = await import('../src/net.js');
  const handlers = new Map();
  const room = {
    onPeerJoin() {}, onPeerLeave() {}, onPeerStream() {}, leave() {}, getPeers: () => ({}),
    route: async () => ({ transport: 'server' }), ping: async () => 42,
    makeAction: (name) => [() => {}, (handler) => handlers.set(name, handler)],
  };
  const network = joinMatchmaking('00000000-0000-4000-8000-000000000001', { joinRoom: () => room, localId: 'a', helloIntervalMs: 1e6 });
  try {
    assert.equal(network.direct, false);
    handlers.get('hello')({ v: 1, waiting: true }, 'b');
    handlers.get('accept')({ v: 1 }, 'b');
    assert.equal(network.direct, false);
    assert.deepEqual(await network.connectionReport(), { relayed: true, latency: 42 });
  } finally { network.leave(); }
});
