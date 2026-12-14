# FuseIn member preview

This branch extends V7. Keep production separate. The animation assets are unchanged. The landing footer links to /app/. The API uses Vercel functions with no additional runtime packages.

## Deployment

Apply database/early-access.sql, product.sql, activation.sql, author.sql, conversations.sql, workspace.sql and member_access.sql in order on a new dedicated Supabase project. Use only a publishable key. The preview replaces V7 service-role and founder-ID requirements. Set branch-scoped sensitive FUSEIN_SUPABASE_URL, FUSEIN_PUBLISHABLE_KEY and FUSEIN_RATE_SECRET (random 32 bytes encoded as hex). Store only the SHA-256 digest of the UTF-8 secret in fusein_private.gateway.digest. Rotate both together. Keep FUSEIN_INTAKE_OPEN and FUSEIN_PRIVACY_APPROVED false until approved. A closed form does not disable member sign-in.

Provision the founder through trusted database administration. Manage ordinary members in the founder dashboard. Only the designated founder gets founder=true. Never put personal addresses in this repository. Require email confirmation in Supabase Auth. Configure the Auth Site URL to the preview /app/ before activation. Users activate via /app/#activate and return to sign in. Sessions last at most 15 minutes in the browser. Revoking the invitation denies future data access. Before wider access, configure reliable mail delivery, recovery, abuse protection and founder MFA. Do not collect confidential files. Each member can start one private conversation per listing. Either participant can reply. Withdrawing a proposal or deleting its listing removes the conversation. External links support courses, roles and suppliers. Payments, licensing, course delivery and recruiting workflows are outside this preview.

## Verification

Run node --test tests/*.cjs and run tests/access.sql only on a disposable or prelaunch database. It rolls back all fixtures. For the mock UI test install Python Playwright plus Chromium and run python tests/workspace.py against a static server at 127.0.0.1 port 8090. Also verify email delivery, real sessions and redirects on the intended deployment. Confirm closed registration at /api/intake.

## Member tools

The company directory supports one self-reported page per owner. Companies are not independently verified. Each company listing is bound to its manager by the database. Listing owners can review response stages in Inbox. Saved progress is personal, including application status and course progress. External applications, course completion and supplier contacts are self-reported. Unread totals refresh on navigation and inbox refresh. Founder totals are aggregate counts separate from the paginated inquiry list.

## Private pilot

Approve an email in Member access, then copy the activation link for private delivery. The URL carries no credentials and approval does not send mail. The member must confirm their own address. Configure delivery for external recipients and ensure the preview is accessible before inviting external testers. Keep public intake closed. Removing access blocks subsequent requests and retains profile data. Restore requires a new login. Run tests/members.sql in addition to tests/access.sql.

## External usability tour

Use /tour/ for feedback with fictional records. This route loads the workspace interface with a memory-only simulator and a Content Security Policy blocking network connections and form submission. It never grants a member session. Refresh to reset. Do not enter private data. The preview host remains protected, and a Vercel share link covers the entire deployment, not only this route. For a tour-only handoff, use the standalone offline version. External account confirmation still requires an authorized mail sender.
