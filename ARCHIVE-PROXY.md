# Archive proxy

Server-side archive.today fetcher with a shared cookie jar + a real Chromium you
solve CAPTCHAs in. It's the fallback, not the main path.

## Fetch order (`src/utils/archiveProxy.ts`)

1. **Device cache** — IndexedDB (`payless-archive-cache`, 200 newest pages). Only
   pages with archive content get stored, so a "no results" search never sticks.
2. **Direct from the device** — archive sends `Access-Control-Allow-Origin: *`,
   so a cookieless (`credentials: "omit"`) cross-origin `fetch` is readable. A
   clean residential IP gets snapshots with zero cookies. 8s timeout. An empty
   body counts as a miss: archive answers some browsers with a 0-byte 200.
3. **Proxy, on any direct miss.** `/health`'s `warm` only flips after a
   successful `/fetch`, so gating on it kept a working proxy unused.
4. **Solve gate** — the CAPTCHA button opens the proxy's `/solve`, never
   archive.today itself.

Once direct gets a challenge, the device stops hitting archive directly for 10
minutes (only when a proxy is configured). Polling a throttled IP every few
seconds makes the throttle worse, and bursts throttle residential IPs too.

Why the solve has to go through the proxy: archive clearance is tied to the
cookie, not the IP. After a solve, a cookieless request from the same IP still
gets 429. Solving in your own browser earns cookies that the app's cookieless
fetch never sends (`ACAO: *` forbids credentialed reads), so the solve has to
land in the proxy's jar.

## Why the VPS (and the catch)

archive.today `429`s datacenter **and** commercial-VPN IPs. Tested from the VPS:
raw IP and all Surfshark exits (FR/US/UK/DE) → `429 + reCAPTCHA`. Only residential
IPs pass clean.

But the VPS isn't hard-banned — `archive.ph/` returns `200`, only content fetches
get challenged, and a `429` sets `qki=…; Max-Age=3600`. Solving the reCAPTCHA
**once from the VPS** clears that cookie → archive serves content for a warm
window (~1h, shorter on a flagged IP). Re-solve when it goes cold. That's the
whole model: one shared jar, warmed by one solve, used by every device.

## Local dev

`bun run dev` starts the app + proxy (`scripts/dev.ts`). CAPTCHA → a Chromium
window opens on your screen; solve the checkbox, the article loads. Cookie jar is
in-memory unless `COOKIE_STORE_PATH` is set.

## Production (Scaleway Dedibox, plain compose)

Runs on the cruisello Dedibox (`ssh cruisello-box`, 51.158.156.34) since
2026-12-13, as a plain compose project next to the box's other apps. It is not a
Coolify resource; the box's Coolify Traefik (`coolify-proxy`) only routes to it.

- `/opt/payless-archive-proxy/` (root-only): `src/` is a clone of
  `deploy/archive-proxy`, `docker-compose.yml` builds `src/Dockerfile.archive-proxy`,
  `.env` (600) holds `OPENAI_API_KEY` (only used with `AUDIO_SOLVE=1`).
- Container `payless-archive-proxy` in `ops.slice`, capped at 1.5 GB / 2 CPUs,
  on the `coolify` network. Traefik labels map `archive.fly-n.nl` → `8788` with
  the `letsencrypt` resolver. Port 443 only accepts Cloudflare IPs.
- Cookie jar: external volume `payless-archive-data` (`/data/cookies.json`).
- DNS: `archive.fly-n.nl` A → 51.158.156.34, proxied, zone SSL mode `full`.
  There is no `archive-vnc.*` record any more.

**Deploy.** Land the change on `main`, then fast-forward the release pointer:

```bash
git push origin main:deploy/archive-proxy
```

`payless-archive-proxy-deploy.timer` runs `/opt/payless-archive-proxy/deploy.sh`
every 2 minutes. When the branch moved, it resets `src/`, rebuilds and recreates
the container (the running commit is the `payless.commit` label). Force a rebuild
with `sudo /opt/payless-archive-proxy/deploy.sh --force`; logs are in
`journalctl -u payless-archive-proxy-deploy`. Pushing to `main` alone only
redeploys the Vercel frontend.

If a new deploy answers with Coolify's "Site not available" 503 page, check
`docker logs coolify-proxy` for `Cannot connect to the Docker daemon`: with
`live-restore` on, a Docker daemon restart leaves Traefik on a dead socket and it
stops seeing new containers. `docker restart coolify-proxy` fixes it.

### noVNC lockdown (no password, gated to Payless)

noVNC is not a public door. `x11vnc`/`websockify` bind **loopback only**; the proxy
serves noVNC same-origin under `/vnc/*` and only opens the websocket
(`/vnc/websockify/<token>`) when the token is unexpired **and** its solve session
is still `solving`. The token is minted per `/solve` and embedded in the solve
page — so noVNC is reachable only during a real, app-initiated solve, and there is
no password prompt.

Cookie jar persists to the `archive-data` volume (`/data/cookies.json`), so it
stays warm across restarts.

### Point the app at it

Set in the **Vercel** project (build-time, Vite inlines it), then redeploy:

```
VITE_ARCHIVE_PROXY_URL=https://archive.fly-n.nl
```

### Warm it once

Open a paywalled article in the app → tap the CAPTCHA prompt → the solve page
shows archive's own reCAPTCHA widget → tick it and pick the images. The app's
silent-retry loop then loads the cleaned article. Every device stays warm until
the `cf_clearance` cookie expires.

## Endpoints

| Path | Purpose |
|---|---|
| `GET /session` | Issue a session id (`sid`). |
| `GET /fetch?url=&sid=` | Fetch archive HTML via the jar. Returns `{status, captcha, html, challengeUrl}`. |
| `GET /solve?url=&sid=` | Native solve page: archive's reCAPTCHA widget, solved in the visitor's browser. |
| `GET /solve?url=&sid=&mode=vnc` | Tiered server-side solve page (auto → audio+input → noVNC). |
| `POST /solve-token?sid=` | Body `{url, token}` — posts the token to archive's `/cdn-cgi/l/chk_captcha` from the VPS and keeps the clearance cookie if `/fetch` then clears. |
| `GET /solve-status?sid=` | Poll `idle\|solving\|awaiting-answer\|done\|error` + `mode` + `audioTs` + cookies + `warm`. |
| `GET /solve-audio?sid=` | The captured reCAPTCHA audio clip (`audio/mpeg`), for the operator to play. |
| `POST /solve-answer?sid=` | Body `{answer}` — the operator's transcription of the audio (tier 2). |
| `GET /challenge?url=&sid=` | Reverse-proxy an archive page (link-rewritten) — used inside the solve flow. |
| `GET /vnc/*` | Same-origin noVNC static (proxied from loopback websockify) — tier-3 fallback. |
| `WS /vnc/websockify/<token>` | Gated VNC bridge — only opens for a live solve token. |
| `GET /health` | `{ok, cookies, warm}`. |

### Solve tiers

`/solve` renders archive's reCAPTCHA widget (its site key works on any origin)
in the visitor's own browser: real taps, the phone's own IP reputation, so a
normal image grid. The token goes to `/solve-token`, which submits it to archive
from the VPS; archive binds `cf_clearance` to the IP that submits it, so the
cookie is valid for the proxy. A link on that page falls back to `mode=vnc`.

In `mode=vnc` the page opens noVNC straight away: Google no longer serves the audio
challenge to the VPS IP, so the driven tiers below only waste time. Set
`AUDIO_SOLVE=1` to re-enable them; they escalate and fall through to noVNC:

1. **Auto** — the server ticks the reCAPTCHA checkbox, switches to the audio
   challenge, and (if `OPENAI_API_KEY` is set) transcribes the clip with Whisper
   and submits it. No operator interaction.
2. **Manual audio** — if there's no key or transcription fails, the solve page
   plays the captured clip and takes a typed answer (`/solve-answer`), which the
   server fills into reCAPTCHA and verifies.
3. **noVNC** — if reCAPTCHA blocks the audio path (automated-queries), the gated
   same-origin browser view opens for a fully manual solve.

## Env reference

| Var | Default | Notes |
|---|---|---|
| `ARCHIVE_PROXY_PORT` | `8788` | Proxy API port. |
| `COOKIE_STORE_PATH` | _(unset)_ | Persist jar to this path. Container: `/data/cookies.json`. |
| `CROSS_SITE` | auto (`1` when `VNC_INTERNAL`/`VNC_URL` set) | `sid` cookie `SameSite=None; Secure` for Vercel→VPS. |
| `VNC_INTERNAL` | _(unset)_ | `1` = serve + gate noVNC same-origin through the proxy (production default). No password, no public VNC port. |
| `NOVNC_PORT` | `6080` | Loopback port websockify listens on inside the container. |
| `VNC_URL` | _(unset)_ | Legacy: external noVNC URL embedded in the solve page. Superseded by `VNC_INTERNAL`. |
| `AUDIO_SOLVE` | _(unset)_ | `1` = try the driven audio solve before noVNC. Off by default: the VPS IP gets image-only challenges. |
| `OPENAI_API_KEY` | _(unset)_ | Enables tier-1 auto-transcription (Whisper) of the audio challenge. Unset = skip to manual audio. |
| `TRANSCRIBE_MODEL` | `whisper-1` | STT model used when `OPENAI_API_KEY` is set. |
| `CHROME_PATH` | _(unset)_ | Override Chromium binary; base image auto-detects. |
