# FuseIn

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

Member signups, profiles, company pages, posts, private proposals and support tickets are live. External resources, applications, and course progress are self-reported. Contracts, payments, proprietary file hosting and native course delivery remain outside the beta.

Email logins use an unverified, normalized identifier hashed into the reserved em_ namespace. Keep the mapping stable. Never use it as proof of mailbox ownership, for contact, or for automatic account linking. Existing invited emails route to the original login. Before issuing new invitations check for an existing email alias to avoid shadowing a self-service account.
