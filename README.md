# Parcel tracker

A single-page parcel tracker. Enter a Delhivery waybill (AWB) number to see the expected delivery date, current status, the parcel's route and every scan along the way.

Plain HTML, CSS and JavaScript (ES modules). No build step, no dependencies.

## Features

- Expected delivery date and current status, shown on a road-sign style header
- Journey view: the route from the first scan to your PIN code, with the truck's current position
- Timeline of every scan, newest first
- Return pickups (`currentFlow: "Reverse"`): pickup wording, free-text dates like "Pickup Today", and addresses with only a PIN code
- Shipment details with a one-click copy for the waybill number
- Recent searches saved in your browser (localStorage); remove one or clear them all
- Dark mode by default, with a toggle that remembers your choice
- Shareable links: `?awb=<number>` opens a shipment directly
- Mobile-first, keyboard accessible, and respects reduced-motion settings

## Project structure

```
.
├── index.html            Page markup
├── style.css             All styles
├── script.js             Entry point: DOM events and app flow
├── js/
│   ├── config.js         Settings (proxy URL, storage key, AWB format)
│   ├── api.js            Fetches tracking data through the proxy
│   ├── shipment.js       Turns the API response into display data
│   ├── views.js          Builds the HTML for each screen state
│   ├── storage.js        Recent searches in localStorage
│   ├── theme.js          Dark/light mode toggle
│   └── format.js         Text and date helpers
├── assets/
│   └── images/           Icons and images
└── proxy/
    ├── server.js         Local dev server + proxy (Node)
    ├── worker.js         Production proxy (Cloudflare Worker)
    ├── rate-limiter.js   Per-IP request counter (Durable Object)
    └── wrangler.toml     Worker deploy settings
```

## Why there is a proxy

The tracking API only answers requests that look like they come from `www.delhivery.com`. A request has to carry that site's `Origin` and `Referer` headers. Without them, the API returns `401`.

A web page can't meet that requirement by itself:

1. **Browsers don't let JavaScript set `Origin`, `Referer` or `User-Agent`.** They're on the [forbidden headers](https://developer.mozilla.org/en-US/docs/Glossary/Forbidden_request_header) list. The browser always sends your site's real origin.
2. **CORS blocks the response.** The API replies with `Access-Control-Allow-Origin: https://www.delhivery.com`, so the browser won't let any other site read the data.

The proxy is a small server that sits in between. The page calls the proxy, and the proxy calls the API with the required headers. It then sends the response back with CORS headers that allow your site.

```
Browser (your site) ──▶ Proxy ──▶ dlv-api.delhivery.com
                   ◀── JSON ◀──
```

## Run locally

Requires Node 18 or later.

```bash
node proxy/server.js
```

Open http://localhost:8787. The local server serves the site and the proxy from the same origin, so no configuration is needed. Set `PORT` to use a different port.

Opening `index.html` directly from the file system won't work. ES modules and the API call both need a server.

## Deploy

GitHub Pages only serves static files, so the proxy runs separately on Cloudflare Workers (the free plan is enough).

### 1. Deploy the proxy

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Create Worker**.
2. Replace the default code with [proxy/worker.js](proxy/worker.js).
3. In `ALLOWED_ORIGINS`, replace `YOUR-GITHUB-USERNAME` with your GitHub username.
4. Deploy, and copy the worker URL, for example `https://parcel-proxy.you.workers.dev`.

Or use the CLI, which reads [proxy/wrangler.toml](proxy/wrangler.toml):

```bash
cd proxy
npx wrangler login
npx wrangler deploy
```

A new workers.dev subdomain can take a few minutes to start answering after the first deploy.

### 2. Point the site at the proxy

In [js/config.js](js/config.js), set `PROXY_URL` to your worker URL.

### 3. Publish on GitHub Pages

1. Push the repository to GitHub.
2. Go to **Settings → Pages**. Under **Source**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
3. The site is published at `https://<username>.github.io/<repository>/`.

## Configuration

| Setting | File | Purpose |
|---|---|---|
| `PROXY_URL` | `js/config.js` | Worker URL used outside localhost |
| `RECENT_SEARCHES_MAX` | `js/config.js` | How many recent searches to keep (default 8) |
| `DEFAULT_THEME` | `js/config.js` | Theme for first-time visitors (default `dark`) |
| `ALLOWED_ORIGINS` | `proxy/worker.js` | Sites allowed to call the worker |
| `PORT` | environment variable | Local server port (default 8787) |

## Security

- **Proxy abuse:** the worker only answers requests from `ALLOWED_ORIGINS`. Scripts can fake that header, so each visitor IP is also limited to 30 lookups a minute by a Durable Object counter. Change `RATE_LIMIT` in `proxy/worker.js` to adjust it.
- **Content Security Policy:** it's set with a `<meta>` tag in `index.html`, because GitHub Pages can't send custom headers. If you edit the inline theme script, update its `sha256` hash in the policy, or browsers will block the script.
- **Local server:** it listens on `127.0.0.1` only, serves only the site's files, and rejects requests with an unexpected `Host` header.

## Notes

- This is an unofficial personal project and isn't affiliated with Delhivery. It depends on an undocumented API that may change or stop working at any time.
- Recent searches and the theme choice are stored only in your browser and never leave your device.
