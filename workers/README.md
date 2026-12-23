# Pulse daily editions

The staging and production collectors run on Cloudflare Workers. Each has a dedicated metadata namespace and no SAGE credentials. Each UTC day it fetches 28 public feeds at 04:00–04:27 and 16:00–16:27, then assembles an edition at minute 35. When adding a feed, update the cron range and the source count test together. Keep collection and assembly separated to allow KV propagation.

The only HTTP endpoint is GET /edition.json. Verify checked advances, items has distinct URLs, unavailable lists any stale sources, and added counts new publications above the prior watermark. A late or backdated item can appear without incrementing added. An outage retains the last successful batch for up to 72 hours. SAGE falls back to live collection after 18 hours without an edition. The app caches responses, so allow time for the new edition to reach readers.

The staging Pages preview uses the staging edition URL directly. For another environment, configure SAGE_PULSE_EDITION with a trusted, environment-specific HTTPS endpoint. Do not point production at staging. Use wrangler.jsonc for staging and wrangler.live.jsonc for production. Vercel production defaults to the live Worker when no override is configured.

Home remembers public card fingerprints for this browser after 1.6 seconds with at least 45% visible. Clearing site storage or switching devices resets this history. Pulse retains the complete current edition. The feed downloads metadata only. Opening an embedded player contacts its provider. Dailymotion uses outbound links.

Verification uses node --test tests/*.test.cjs and separate staging browser checks. In case of a provider issue, remove its channel, update matching frame and engagement allowlists, and regenerate the edition. A new edition may contain fewer clips when publishers have no recent material.
