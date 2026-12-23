# Pulse on SAGE-Staging

The `pulse-collector` Supabase Edge Function uses the same source allowlists and parsers as Pulse. The staging database keeps a single published edition and the last successful batch per source. Only the published edition columns are readable by the public API. The staging Cron job runs at 04:28 and 16:28 UTC. A failed source can reuse its most recent batch, and a failed refresh preserves the published edition.

Use only the Supabase project `ftebgucyoplxavcduxbc` and a Vercel Preview branch with `SAGE_PULSE_BACKEND=supabase`. The existing Vercel production configuration and Cloudflare deployment are separate. The preview build checks the Supabase URL and blocks builds with an unverified environment.

Install `supabase/functions/pulse-collector/staging.sql` on the staging project only. Apply the final scheduling statement after the function is active. Bundle `supabase/functions/pulse-collector/index.ts` as ESM using esbuild with `--platform=browser --external:node:buffer --banner:js="import { Buffer } from 'node:buffer';"`. Deploy the bundle as the function's entrypoint. The function authenticates the scheduler using the server-generated Vault token, so no token value is required in the function deployment.

Verify the Cron run and the HTTP response, then confirm `/api/wire?pulse=1` returns `mode: 'supabase'` in the Vercel preview. A publishable key should be able to read the edition but should lack access to the saved source batches.
