# Zoneline

An open agentic website: open hackathons and prize competitions, every deadline on the
visitor's own clock, a shortlist kept in the browser, and a calendar (.ics) download. An
agent network runs in the visitor's browser on their own key, uses the page's own
functions as tools, and can be called by other agentic sites.

Built with the `agentify-website` skill from
https://github.com/cognizant-ai-labs/agentic-web (runtime copied unchanged in `runtime/`).

## Run it locally

Needs Node.js 22 or newer. From the folder that holds both `agentic-web/` (the cloned repo)
and `zoneline/`:

```shell
node agentic-web/skills/agentify-website/scripts/build_network.mjs zoneline/zoneline.hocon --manifest zoneline/agent-manifest.json --check
node --test "zoneline/tests/*.test.mjs"
node agentic-web/skills/agentify-website/scripts/serve_site.mjs zoneline --port 8080
```

Open http://127.0.0.1:8080/, expand **⚙ AI model settings**, and connect Otari or
OpenRouter, or paste a key. The assistant sends your messages, and the page data it reads,
to the LLM provider you pick. On localhost the runtime also keeps the key in a cookie, so
use a key with a low spending limit, and afterwards select **Delete setup** under
**Advanced settings (optional)** and close the tab.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `favicon.svg` | The page |
| `data/listings.json` | The listings (public, served with CORS) |
| `js/board-core.js` | Business rules: filters, time zones, the .ics file. No DOM. |
| `js/app.js` | The page object `App.page`; the page's own controls call its methods |
| `js/action-schemas.js` | Names, descriptions and schemas of the two shared reads |
| `site-actions.js` | Registers the four site actions (`website_*` tools) |
| `site.js` | Boots the runtime and mounts the chat |
| `zoneline.hocon` | Source of the agent network |
| `zoneline.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html`, `bridge/agent-manifest.json` | Written by the build. Do not edit. |
| `agent-manifest.json`, `links.json` | Public bundle files |
| `bridge/bridge-actions.js` | The reads shared with other agentic sites |
| `_headers` | CORS and worker CSP for Netlify / Cloudflare Pages |
| `runtime/` | The skill's browser runtime, unchanged |
| `tests/` | Node tests with a DOM stand-in and a scripted model |

## The network

One agent, `desk_assistant`, model `alibaba/qwen3.8-flash` on hosted Otari by default.

| Action | Effect | Wraps |
| --- | --- | --- |
| `get_listings` | read | `App.page.getListings` → `Board.query` (filters: `closes_within_days`, `skills`, `min_prize`, `include_closed`, `timezone`) |
| `convert_deadline` | read | `App.page.convertDeadline` → `Board.convert` |
| `save_to_shortlist` | write | `App.page.saveToShortlist` (localStorage) |
| `export_calendar_ics` | write | `App.page.exportCalendarIcs` → `Board.buildIcs` (download) |

Network URL once hosted: `https://<your-host>/zoneline`. Other agentic sites that call
it get no page tools; they get the two reads the bridge shares with every site (`"*"`):
`get_listings` and `convert_deadline`, which return only what the public page shows. Their
visitor also gets a consent card if this network asks Spare Hours.

## Linked site: Spare Hours

- Network URL: `https://spare-hours-agent.pages.dev/spare_hours` (label "Spare Hours").
- Its bridge shares one read with every site: an effort calculator (typical hours by kind of
  entry, and the latest start day at a given number of hours a week).
- The consent card shows the partner's host and the first 140 characters of the request.
  **Always allow** skips the card for that host until the page is reloaded.
- A request holds only the kind of entry, a deadline date and hours a week. The assistant is
  told never to put names, emails, phone numbers or codes in it; the runtime does not filter
  it, so the visitor checks it on the card.
- The partner's network runs in this browser on the visitor's key, and a call costs more
  than the card's token estimate.

## Limits

- Static hosting only; the runtime is a patched copy of nsdeploy's.
- `write` actions (shortlist, calendar download) run without a dialog. Both stay in the
  visitor's browser and can be undone or ignored.
- The listings are a hand-checked snapshot (see `checkedOn` in `data/listings.json`).
- The LLM provider must allow CORS. The network file, instructions included, is public.
