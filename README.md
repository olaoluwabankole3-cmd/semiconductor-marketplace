# Semiconductor Network

**Working name · Landing-page prototype · December 2026**

A proposed professional and commercial network for the global semiconductor industry: one shared identity connecting professional networking, learning, chip-design commerce, careers, and manufacturing services.

This repository contains the first static landing page and the product plan. It is the starting point for development, not a working marketplace.

## Live preview

**https://semiconductor-marketplace-three.vercel.app/**

Hosted on Vercel as a public static preview. The project is connected to this GitHub repository, with `main` as the production branch.

Vercel settings: framework **Other**, no install or build command, and output directory **`.`**. No application environment variables or backend are required for this preview.

## Mission

> To democratize access to the global semiconductor industry by connecting and empowering people, institutions, and businesses through one trusted platform for learning, collaboration, innovation, and commerce.

## What is included

- Responsive landing page with the agreed mission and all five ecosystem pillars.
- A preview of the early-access form, with native field validation and clear preview feedback.
- Keyboard focus styles, a skip link, reduced-motion support, and semantic form labels.
- Local styles, JavaScript, and SVG artwork; no package installation or build step.
- [Product blueprint](docs/PRODUCT_BLUEPRINT.md) and [prioritized development backlog](docs/BACKLOG.md).

## Current status

| Area | Status |
| --- | --- |
| Landing page and navigation | Implemented static prototype |
| Early-access form | Local interaction preview only; no registrations collected |
| Authentication and user profiles | Planned |
| Portfolios, listings, requests, and proposals | Planned |
| Academy, careers, and manufacturing directories | Planned |
| Payments and confidential chip-design delivery | Deferred |
| Public website deployment | Live on Vercel as a static preview |

No user accounts, partners, listings, testimonials, or commercial transactions are represented as already existing.

## Run locally

From the repository root:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). Stop the server with `Ctrl+C`.

Python is needed only for this convenient local server. The site itself uses plain HTML, CSS, and JavaScript and can be served by a static host.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Landing-page content, navigation, and form markup |
| `assets/styles.css` | Layout, colors, responsive rules, and accessibility styles |
| `assets/main.js` | Copyright year and non-submitting signup preview |
| `assets/favicon.svg` | Local chip illustration for the browser tab |
| `docs/PRODUCT_BLUEPRINT.md` | Mission, roles, user journeys, architecture, and release scope |
| `docs/BACKLOG.md` | Ordered development work and acceptance criteria |

## The waitlist is not live

Use sample details to try the form. Clicking **Preview signup** validates the fields, displays a preview message, and clears them. It does not send a request, create a registration, save information in browser storage, or send email.

The fields are disabled in the HTML until the script installs its submit handler. They remain disabled if JavaScript is unavailable. The page's Content Security Policy also blocks native form submission. No analytics or third-party assets are included.

Before opening actual registration, implement the persistence and privacy work in backlog item **F02**, verify saved records through an authorized backend, and replace the preview copy. Update the Content Security Policy deliberately for the chosen endpoint; do not remove it merely to make a form submit.

## Hosting and release checks

All assets use relative URLs and the prototype needs no build command. Serve `index.html` and the `assets/` directory from the same static site. Hosting this preview does not activate a waitlist.

Before public promotion:

1. Inspect the deployed page on narrow mobile and desktop screens, including the header and long hero heading.
2. Check section links, keyboard navigation, reduced motion, field validation, and preview feedback.
3. Confirm that the form is disabled without JavaScript and that no personal information appears in requests or URLs.
4. Check for missing assets, console errors, and readability of the form notice.
5. Record the live URL and deployment status after verification.

The source review checked local assets, internal links, JavaScript syntax, and preview safeguards. On December 8, 2026, the public Vercel site opened without a login; its desktop layout and notice styling rendered, required-field validation worked, and a sample submission showed the preview message and cleared the fields. No application errors appeared in the inspected browser console. Dedicated narrow-screen and no-JavaScript browser checks remain release tasks.

## Development direction

The first application workflow is **profile → portfolio → buyer request → proposal → introduction**. Education and manufacturing begin as directories. Chip engineering stays in external EDA tools; complete proprietary design files are not stored by this prototype.

Keep credentials out of source control. The final brand, database, authentication provider, and production signup destination are still to be selected. Vercel hosts the static preview.
