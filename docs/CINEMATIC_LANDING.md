# FuseIn cinematic landing page

This isolated preview replaces the original landing page with a responsive, branded concept. Existing source and product planning files remain in the base branch. The brand name is provisional pending clearance.

## Implementation
- Exact outlined dark-background FuseIn logo and symbol from the brand kit.
- Canvas 2D renders projected 3D geometry (four-layer exploded chip assembly), etched traces, moving signal pulses and pointer orbit. No external 3D library, video, or stock image. Canvas is capped at 1.5 device pixel ratio and roughly 30 fps; rendering suspends offscreen and when the tab is hidden. Reduced-motion mode and a pause button use a static view. An SVG is provided when JavaScript or canvas is unavailable.
- Five product sections, interactive pillar explorer, four audience journeys and founding-stage invitation. Mobile navigation, responsive layout, keyboard focus, no-data collection.
- No real waitlist, contact intake, payment or investment offer. Calls to action explore the product and founding vision; registration is clearly closed. No partner claims or production feature claims.

## Review
Run a static server and check 1440px, 768px, 390px and 320px views, mobile menu, keyboard navigation, pillar and audience selection, motion pause/reduced motion, no-JS fallback, links, console, and no network writes. This branch is a preview and has not been approved for production.
