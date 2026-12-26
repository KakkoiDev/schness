# Handoff: deploy the Cloudflare relay for schness.com

For an AI or person with access to the owner's Cloudflare account. No knowledge of Schness is needed.

## Goal

`https://schness.com` must be allowed to use the Worker at `p2p-core-cloudflare.kakkoidev.workers.dev`.
The code and settings are ready. **Only the deploy is missing.**

## State on 2026-12-26, 16:27 UTC

| Site asking to connect | Now | Wanted |
|---|---|---|
| `https://schness.com` | 403 "Origin denied" | 101 |
| `https://mini-flow.kakkoi.dev` | 101 | 101 |
| `https://example.com` | 403 | 403 |

- The Worker is up, with an older list of allowed sites.
- The owner ran a deploy twice and nothing changed at this address. The cause is not known. Likely: another Cloudflare
  account, a deploy that failed, or an old copy of the repository.
- The right setting is on `main` of `KakkoiDev/p2p-core-cloudflare` since commit `a526617`:
  `ALLOWED_ORIGINS = "https://mini-flow.kakkoi.dev,https://schness.com"`.
- This build ran locally with `wrangler dev`: a message crossed it for schness.com, and example.com was refused.

## What it is for

Schness players talk directly, browser to browser. Some mobile and office networks block that, and there the game goes
through this Worker. The game already dials it (`src/net.js`), so nothing in the Schness repository has to change.

## Steps

You need Node.js 22 or newer, and a login or API token that can edit Workers in the owner's account.

1. **Get both repositories, side by side.** The Worker's code is in `p2p-core`, so the deploy fails without it.

   ```sh
   git clone https://github.com/KakkoiDev/p2p-core.git
   git clone https://github.com/KakkoiDev/p2p-core-cloudflare.git
   cd p2p-core-cloudflare
   grep ALLOWED_ORIGINS wrangler.toml   # must list https://schness.com
   node --test ../p2p-core/cloudflare/protocol.test.mjs
   ```

2. **Check the account before deploying.**

   ```sh
   npx wrangler@4 whoami
   npx wrangler@4 deployments list
   ```

   The second command must list earlier deployments of `p2p-core-cloudflare`. If it says the Worker does not exist, this
   is the wrong account: stop and ask the owner. A deploy there would make a second relay at another address.

   For a login use `npx wrangler@4 login`. Without a browser, set `CLOUDFLARE_API_TOKEN` (the "Edit Cloudflare Workers"
   template) and, if the token sees several accounts, `CLOUDFLARE_ACCOUNT_ID`. Never commit either or paste them in a chat.

3. **Deploy.**

   ```sh
   npx wrangler@4 deploy
   ```

   The address it prints must be exactly `https://p2p-core-cloudflare.kakkoidev.workers.dev`.

**Without a terminal:** in the Cloudflare dashboard open Workers & Pages → `p2p-core-cloudflare` → Settings → Variables,
set `ALLOWED_ORIGINS` to `https://mini-flow.kakkoi.dev,https://schness.com`, and deploy.

## Check the result

Who may connect (101 is yes, 403 is no). Expect 101, 101, 403:

```sh
for site in https://schness.com https://mini-flow.kakkoi.dev https://example.com; do
  curl -s --http1.1 --max-time 4 -o /dev/null -w "$site %{http_code}\n" -H "Origin: $site" \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
    -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    'https://p2p-core-cloudflare.kakkoidev.workers.dev/__p2p-core/ws?room=check:1'
done
```

That a message gets across. Save this as `relay-test.mjs` in an empty folder, then `npm init -y && npm i ws && node relay-test.mjs`:

```js
// Two clients join one room and one sends the other a message. Exits 0 only if it arrives.
import WebSocket from 'ws';
const relay = process.argv[2] ?? 'wss://p2p-core-cloudflare.kakkoidev.workers.dev';
const origin = process.argv[3] ?? 'https://schness.com';
const room = `relay-test:${crypto.randomUUID()}`;
const join = (id) => new Promise((ready, fail) => {
  const socket = new WebSocket(`${relay}/__p2p-core/ws?room=${encodeURIComponent(room)}`, { origin });
  socket.on('error', fail);
  socket.on('open', () => { socket.send(JSON.stringify({ t: 'join', room, id })); });
  socket.on('message', (raw) => { if (JSON.parse(raw).t === 'peers') ready(socket); });
});
setTimeout(() => { console.log('FAIL: nothing arrived in 10 s'); process.exit(1); }, 10_000);
try {
  const first = await join('first'), second = await join('second');
  second.on('message', (raw) => {
    const message = JSON.parse(raw);
    if (message.t === 'm' && message.from === 'first' && message.d === 'hello') { console.log('OK: a message crossed the relay'); process.exit(0); }
  });
  first.send(JSON.stringify({ t: 'm', k: 'test', d: 'hello' }));
} catch (error) { console.log(`FAIL: ${error.message}`); process.exit(1); }
```

Then a real match: open schness.com on a phone using mobile data and invite a laptop on Wi-Fi. The talk panel says
"Peer-to-peer · direct" or "Relayed, not direct". Both are fine. Voice and video need a direct link; the relay carries
moves and chat only.

## If it goes wrong

| What you see | Why |
|---|---|
| Still 403 for schness.com after a deploy | Look at the printed address and at `whoami`: it went to another account or Worker. If both are right, look at `npx wrangler@4 deployments list` for the active version. |
| Cannot resolve `../p2p-core/cloudflare/worker.mjs` | `p2p-core` is not cloned beside this repository. |
| 101 for schness.com, but no match on a blocked network | Close the tab and open schness.com again, so that it runs the newest version. |

## Limits

- Keep the Worker's name, the `ROOMS` binding and the `v1` migration. Mini Flow uses the same Worker.
- Keep `https://mini-flow.kakkoi.dev` in the list. Do not use `*`, or any website could use the relay.
- Change nothing else in the Cloudflare account.
- To undo: `npx wrangler@4 rollback`.

## Report back

The two check results, the address the deploy printed, and what had gone wrong before, if you found out. Then the first
line under "Known gaps" about the relay in Schness's `DECISIONS.md` can be brought up to date.
