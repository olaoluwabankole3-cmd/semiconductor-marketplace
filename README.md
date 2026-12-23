# SAGE

A member beta for semiconductor professionals, learners and businesses.

- / serves the cinematic homepage.
- /app/?join=1 accepts an email address or username plus a password.
- /app/ supports usernames and existing email sign-ins. /app/?recover=1 rotates the password and recovery code for self-service accounts.
- /tour/ runs a separate in-memory simulation with fictional activity.
- /founder/ manages membership, support tickets and legacy inquiries.

## Deployment

Vercel serves static files and Node functions. The public branch is main. Use fusein-product for previews. Keep the two inquiry flags false. These flags only apply to the separate early-access inquiry form. See docs/PRODUCT_PREVIEW.md for the historical pilot, tests and configuration.

Apply the SQL migrations listed in docs/PRODUCT_PREVIEW.md, followed by database/handle_accounts.sql and database/member_requests.sql. Deploy supabase/functions/member-accounts/index.js with gateway JWT verification off because this function validates the server-only gateway header against the database before processing accounts. Service credentials remain inside Supabase. Never publish a gateway secret or use a service role in the front end.

Self-service accounts use reserved internal Auth aliases under members.fusein.invalid, with no assertion of real-world identity or contact email. Existing email accounts retain their invite policy. Never grant founder access to internal aliases. Users must retain their private recovery codes. Help requests and deletion requests require founder review. Resolving a ticket does not delete its owner.

## Checks

Run node --test tests/*.test.cjs tests/intake.test.cjs. Test SQL files use temporary fixtures and roll back. Run them on a disposable or prelaunch project only. tests/hosted-beta.cjs is an explicitly opt-in integration script and creates a real temporary QA account which requires cleanup. The default build runs only a read-only connection check.

Member signups, profiles, company pages, posts, private proposals and support tickets are live. Apply database/phase_two.sql after all Phase 1 migrations. This adds quoted bids, milestone decisions, private applications with HTTPS links, versioned company reviews and short text courses. Progress records reflect member actions. Contracts, payments and proprietary file hosting remain outside the beta.

Email logins use a normalized identifier hashed into the reserved em_ namespace. Keep the mapping stable. Never use it as proof of mailbox ownership, for contact, or for automatic account linking. Existing invited emails route to the original login. Before issuing new invitations check for an existing email alias to avoid shadowing a self-service account.


## Optional email codes

Apply database/email_codes.sql after the handle migration. Delivery stays off unless both SAGE_EMAIL_CODES=true and a server-only SAGE_RESEND_KEY are configured. Before activation, verify auth.sagenetwork.site in Resend for accounts@auth.sagenetwork.site, use a sending-only key restricted to that domain in Vercel Production, and test with a controlled mailbox. Never log codes, addresses or keys. Apply database/mail_retry.sql after email_codes.sql. The sender reserves up to 96 sends per rolling 24 hours. Each address has a one-hour window with 30, 60 and 120 second waits, then a wait until the window ends. Codes expire after ten minutes and are bound to the account and purpose.

Apply database/member_email.sql after mail_retry.sql and email_codes.sql. Older email-based members can enable email recovery under Help → Account security using the original sign-in address, current password and a session-bound 10-minute code. Username-only accounts, invitations and founder access keep their existing rules. Private recovery codes continue to work. To pause delivery set SAGE_EMAIL_CODES=false and redeploy. Keep the account mapping and private recovery data intact.

### Google signup

Apply the `google_member_access` migration. Create an External Google OAuth web client with the SAGE homepage and privacy notice, and use the callback URL shown in the Google provider settings in Supabase as Google’s authorized redirect URI. Store the Google client ID and secret in that Supabase provider. In Supabase Auth URL Configuration, allow the exact SAGE callback `https://sagenetwork.site/api/google-auth`. Set `SAGE_GOOGLE_AUTH=true` in Vercel Production and redeploy after testing the provider. For an isolated non-cohort deployment, set `SAGE_GOOGLE_ORIGIN` to its HTTPS origin and use its own allowlisted callback and Auth project.

Google users complete SAGE onboarding and manage recovery through Google. Existing email and username members keep their original sign-in. SAGE does not merge those accounts during Google signup. Private cohorts keep their invitation-only flow.

Run node --test tests/*.test.cjs for the mock provider and workspace tests. Browser layout tests in tests/phase-one.cjs require playwright-core and @sparticuz/chromium in an isolated development environment. They intercept network requests and use sample profiles.

Apply database/activity.sql after phase_two.sql. Activity uses participant permissions and existing read receipts. The founder overview includes current record counts, so withdrawals and deletions may lower totals. The marketplace calculator is local to the browser. It does not use real quotes, store forecasts or create charges.
Run tests/member-flow.sql as one transaction in an isolated test project to exercise the three-member workflow. It uses randomized temporary fixtures and ends with rollback.

### Social feed and messaging

Apply database/direct.sql after activity.sql. Member messages use the authenticated gateway, a one-introduction rule, participant-only history and direct message blocking. Tests in tests/member-flow.sql use disposable fixtures inside a rollback. Listing threads remain separate.

The public /api/wire endpoint requests fixed publisher feeds on demand, restricts outgoing links to their source origins and caches the metadata at the edge for 30 minutes. Headlines link directly to publishers. No article text is published, no AI provider is required, and a discussion is created only when a member publishes it. Home prioritizes member posts. The offline tour uses fictional activity and simulated replies.
