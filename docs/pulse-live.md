# Live Pulse

Vercel reads the published edition from the production Supabase project (`zbzhaotfcqylybblzsib`) using the existing publishable key. A missing, invalid, or stale edition falls back to the configured edition URL, which defaults to the existing live Cloudflare Worker. The browser still requests `/api/wire?pulse=1`.

The `pulse-collector` Edge Function uses the existing publisher allowlists and saves only public metadata. The Supabase Cron job `sage-pulse-live-refresh` runs at 04:28 and 16:28 UTC. The scheduler token stays in production Vault, and its value is separate from staging. The last successful source batches remain restricted to the collector.

The production setup SQL is `supabase/functions/pulse-collector/production.sql`. Run its final schedule statement after the Edge Function is active. Bundle the function with esbuild using `--bundle --format=esm --platform=browser --external:node:buffer --banner:js="import { Buffer } from 'node:buffer';"`. Deploy the resulting module as the entrypoint. The function checks its project URL before serving requests and authenticates the scheduler against Vault.

A live edition served by Supabase has `mode: "supabase"` and usually has additional entries in `more`. The public response reports failed sources under `unavailable`.
