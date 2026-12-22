# SAGE Pulse staging preview

The signed-in For you feed inserts one Pulse card after the second member or editorial post and every three posts thereafter. Sparse feeds show one card. The Pulse tab keeps category filters and paging. The staging-only /app/for-you page uses fictional member posts and the same blend function. Video sources rotate before repeating a channel. Clicking Play opens one YouTube embed, which unloads when scrolled out of view. The standalone /app/pulse route contains only the same public metadata. The staging Pages worker serves GET /api/wire?pulse=1 from lib/pulse.cjs and caches results for 900 seconds. It uses a build-time public metadata snapshot on individual source failures. It never queries member tables. The browser reuses data for 15 minutes on navigation. An open feed does not insert items while someone is reading.

## Source policy

- Add only reviewed, fixed HTTPS sources to the server. Never accept source URLs from requests.
- Keep titles, publisher, publication date, type, topic and canonical link. Never proxy article bodies or player media.
- Preprints link to arXiv abstracts. News links to the original publisher.
- YouTube loads only after a click. The staging frame policy allows https://www.youtube-nocookie.com and the iframe sends the origin for embed identification. Keep a YouTube link visible for playback restrictions.
- A publisher feed can be empty. Verify topic relevance, dated links and embed availability periodically. Failed sources appear in the unavailable array. Cached items can age out.

## Release boundaries

The separate Cloudflare Pages pulse branch uses the staging backend and existing preview secrets. The preview worker adapter and QA harness are local deployment tooling in sage-lab. Production uses Vercel caching and verified public YouTube metadata as a fallback for unavailable channels. Entries expire after 120 days from publication. Only /app permits privacy-enhanced YouTube frames. The staging sample conversations are excluded from the repository. Run node --test tests/*.test.cjs and check click-to-load playback on mobile Safari and desktop.
