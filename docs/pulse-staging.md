# SAGE Pulse staging preview

The cohort Home view shows three public items and a Pulse tab. The standalone /app/pulse route contains only the same public metadata. The staging Pages worker serves GET /api/wire?pulse=1 from lib/pulse.cjs and caches results for 900 seconds. It uses a build-time public metadata snapshot on individual source failures. It never queries member tables. The browser reuses data for 15 minutes on navigation. An open feed does not insert items while someone is reading.

## Source policy

- Add only reviewed, fixed HTTPS sources to the server. Never accept source URLs from requests.
- Keep titles, publisher, publication date, type, topic and canonical link. Never proxy article bodies or player media.
- Preprints link to arXiv abstracts. News links to the original publisher.
- YouTube loads only after a click. The staging frame policy allows https://www.youtube-nocookie.com and the iframe sends the origin for embed identification. Keep a YouTube link visible for playback restrictions.
- A publisher feed can be empty. Verify topic relevance, dated links and embed availability periodically. Failed sources appear in the unavailable array. Cached items can age out.

## Release boundaries

The separate Cloudflare Pages pulse branch uses the staging backend and existing preview secrets. The preview worker adapter and QA harness are local deployment tooling in sage-lab. The repository API variant uses Vercel caching, without the snapshot. No production framing policy or member access changes are included. Before a production release, review publisher mix, moderation controls, iframe policy, cache limits and non-cohort navigation. Run node --test tests/*.test.cjs and check click-to-load playback on mobile Safari and desktop.
