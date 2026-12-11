# FuseIn cinematic city — V2

An isolated landing-page redesign following the founder's requested realistic miniature city direction.

- Three full-screen opening scenes cycle every 6.2 seconds, with manual selection and pause/play.
- The opening lifts away on scroll, revealing a packaged chip. Scroll progress then drives a reversible zoom into the die and a crossfade to an illustrative miniature city.
- Five clickable districts connect the campus to the proposed product pillars. Four user journeys and founding-stage invitations remain available below the film.
- No external image hosts, packages, or scripts. The six WebP images are cropped from purpose-generated AI concept artwork, not photographs of actual facilities. This is layered 2D photographic compositing with transforms, not a real-time 3D simulation or a continuous rendered morph. The city scene has no animated vehicles.
- Responsive layouts, reduced-motion preference, image carousel pause, keyboard focus, skip navigation and no-script static fallback.
- The brand kit's exact outlined dark-background SVG logo and symbol are included. The name is provisional pending clearance. Registration and commercial functionality are not enabled.

## Run locally
Open `index.html` or serve this directory using `python3 -m http.server 8080`. No dependencies or build step.

## Verification
Chromium tests performed in an isolated document assembled from the local source/assets because local URL navigation is blocked in the test environment: viewport widths 1440, 768, 390, and 320 pixels; opening image selection/pause, scroll scene progression and reverse, district controls, audience journeys, mobile menu, reduced motion and no-script fallback. Full browser-device performance measurement and a hosted browser smoke test remain outstanding.
