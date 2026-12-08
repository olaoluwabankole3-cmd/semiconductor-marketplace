# Development Backlog

**Baseline:** December 8, 2026  
**Scope:** A staged path from the current landing-page prototype to a working semiconductor discovery and introduction platform.  
**Product reference:** [PRODUCT_BLUEPRINT.md](PRODUCT_BLUEPRINT.md)

This file describes planned work. An unchecked item is not implemented or available to users. Mark an item complete only after its acceptance criteria are met; record the relevant commit or pull request when the work lands.

## Existing baseline

- The repository contains the static landing-page prototype and its original mission and five-pillar structure.
- The early-access interface is a preview. It does not persist submissions.
- Accounts, profiles, marketplace workflows, directories, payments, and design-file delivery are not implemented.

## Milestone 1 — Publish a trustworthy foundation

### F01 — Landing-page review and deployment

- [ ] Confirm working identity, mission, descriptive copy, and planned-feature labels.
- [ ] Check anchor navigation, keyboard focus, form labels, reduced motion, and layouts at narrow/mobile and desktop widths.
- [ ] Choose the production host and establish a preview deployment workflow.

**Acceptance:** The page is readable and navigable without horizontal scrolling at supported viewport widths. Every visible link leads to its intended destination. No copy claims that the marketplace or enrollment is already operational. Deployment status is recorded only after the deployed page has been checked.

### F02 — Persist early-access registrations

- [ ] Decide the minimum signup fields and the private operator destination.
- [ ] Implement a server-side registration endpoint with validation, duplicate handling, rate limiting, and basic abuse protection.
- [ ] Record consent and the applicable notice version; avoid unnecessary personal data.
- [ ] Provide loading, success, validation, and recoverable failure states.
- [ ] Limit record access to authorized operators and define deletion and retention behavior.

**Acceptance:** A successful submission can be retrieved from the authorized backend. Invalid requests and storage failures cannot produce a success message. Duplicate submission behavior is predictable. An anonymous visitor or another registrant cannot read the signup list. Logs and analytics do not expose submitted personal data.

### F03 — Product operations and feedback

- [ ] Add accurate privacy and service information before production collection.
- [ ] Establish an operator contact and a process for access or deletion requests.
- [ ] Prepare a short designer/buyer interview guide and a consent-based feedback process.

**Acceptance:** A participant can understand what is collected, why, and how to contact the operator. Demonstration profiles, testimonials, and partnership claims are used only with permission and supporting evidence.

## Milestone 2 — One identity and credible portfolios

### I01 — Authentication and account lifecycle

- [ ] Select managed authentication and configure development, preview, and production environments.
- [ ] Implement registration, email verification, login, logout, and recovery.
- [ ] Add protected session checks and a documented account deletion workflow.

**Acceptance:** An unauthenticated visitor cannot use protected operations. Expired or invalid sessions are rejected. Recovery does not reveal another account's private information. Secrets remain server-side and outside the repository.

### I02 — Profiles and onboarding

- [ ] Create profile and skills schemas with migrations.
- [ ] Build onboarding with optional activity interests, without requiring separate identities for each role.
- [ ] Implement profile editing, publication controls, and public viewing.

**Acceptance:** A user can create, update, publish, and unpublish their own profile. Draft/private data is not returned by public endpoints. Changing a URL or resource ID does not grant access to another profile's editing operations.

### I03 — Organization membership

- [ ] Define organization entities and explicit owner, manager, and member permissions.
- [ ] Implement organization creation, membership invitations, and revocation.
- [ ] Separate identity/control checks from any technical verification claims.

**Acceptance:** Only authorized members can manage organization content. Revoked access stops working on the server. Users cannot gain access by supplying another organization's ID. Public badges describe the specific completed check.

### I04 — Portfolio publication

- [ ] Support project summaries, skills, status, evidence descriptions, and permitted demonstration links.
- [ ] Add limited image uploads with type/size checks, ownership validation, and storage rules.
- [ ] Include a publication-rights declaration and content reporting.

**Acceptance:** An owner can publish and remove a permitted project. Failed uploads do not create broken records. Confidential design archives are not accepted. A learning exercise, simulation result, and manufactured design can be described without being mistaken for equivalent evidence.

## Milestone 3 — Complete the buyer-to-designer journey

### M01 — Design and service listings

- [ ] Define distinct offering types for reusable IP and engineering services.
- [ ] Add draft, published, closed/archived, and moderated states.
- [ ] Implement searchable public listings with basic filters and pagination.

**Acceptance:** A seller can publish a clear offering and edit only authorized listings. Buyers can distinguish what is offered, who provides it, and what evidence is available. A listing does not imply a license purchase, verified performance, or guaranteed availability.

### M02 — Buyer project requests

- [ ] Build request creation and editing with requirements, deliverables, timing, relevant skills, and optional budget information.
- [ ] Warn at the point of entry against publishing confidential design details.
- [ ] Provide close/archive actions and clear state rules.

**Acceptance:** A buyer can publish and close a nonconfidential request. Another account cannot edit it. Closed requests cannot silently receive new proposals. Required fields describe enough of the need for a meaningful proposal.

### M03 — Private proposals and shortlisting

- [ ] Let eligible signed-in designers submit a proposed approach, experience, availability, and commercial assumptions.
- [ ] Restrict proposal access to the submitter and authorized buyer recipients.
- [ ] Add proposal statuses and a buyer shortlist workflow.

**Acceptance:** The buyer can review proposals for their own request. Competing designers cannot read each other's proposals. A designer cannot submit to a closed request or modify another proposal. The workflow asks for a proposal, not unpaid completed chip engineering.

### M04 — Inquiries and introductions

- [ ] Add directed inquiries tied to profiles, listings, or proposals.
- [ ] Provide a basic participant inbox with clear unread/status behavior.
- [ ] Apply rate limits, reporting, and recipient authorization.
- [ ] Keep external contracting, payment, and design delivery explicit in the handoff.

**Acceptance:** A buyer and designer can complete discovery, request, proposal, and introduction with two independent accounts. Only intended participants can read the inquiry. No confirmation implies a completed contract, payment, or license.

### M05 — Moderation and operator access

- [ ] Build content/user reports and an operator queue.
- [ ] Add reviewed administrative permissions, reasoned moderation actions, and an audit trail.
- [ ] Define handling for impersonation, prohibited uploads, and misleading claims.

**Acceptance:** Ordinary accounts cannot access admin operations even with direct API requests. Moderation can remove public visibility without destroying the evidence needed to investigate a report. Administrative access to private data is limited and auditable.

## Milestone 4 — Add useful ecosystem directories

### D01 — Academy

- [ ] Add attributed provider and course listings with level, prerequisites, format, and external enrollment links.
- [ ] Give authorized providers a controlled way to submit corrections.

**Acceptance:** A learner can find a relevant course and reach its actual provider. Listings do not imply a partnership or accreditation. No native course progress or certificate claim appears without implementation and evidence.

### D02 — Careers and collaboration

- [ ] Add employer-attributed job, internship, and project opportunity listings.
- [ ] Include application instructions, closing/expiry behavior, and reporting.

**Acceptance:** The application route works, expired listings are identifiable, and applicants understand who receives their information. Private application data is not included in public listing endpoints.

### D03 — Manufacturing and services

- [ ] Add provider capability pages and attributed external or in-platform inquiry routes.
- [ ] Distinguish fabrication, packaging, testing, and engineering services.

**Acceptance:** A team can identify a plausible provider and make an inquiry. Capability information has an identifiable source or responsible provider. The platform does not guarantee process compatibility, pricing, lead time, or fabrication readiness.

## Milestone 5 — Run and learn from a pilot

### P01 — Production readiness

- [ ] Exercise the complete core journey with separate buyer, designer, and operator accounts.
- [ ] Verify cross-account and cross-organization access restrictions.
- [ ] Check mobile/desktop layouts, keyboard operation, and useful failure states.
- [ ] Configure error monitoring, backups, and a restore procedure.
- [ ] Review actual data collection, public claims, and operational responsibilities.

**Acceptance:** The core workflow succeeds, unauthorized access fails, monitored failures reach the operator, and a backup can be restored in a safe environment. No placeholder silently accepts production activity.

### P02 — Qualified pilot participation

- [ ] Recruit a small permissioned group of designers and potential buyers.
- [ ] Obtain realistic profiles, portfolio examples, and requirements.
- [ ] Track qualified proposals, time to useful response, introductions, repeat use, and moderation effort.
- [ ] Interview participants after the first real introductions.

**Acceptance:** Feedback and outcomes are recorded accurately. An inquiry is counted separately from a contract or paid transaction. The next development decision addresses an observed user problem.

## Deferred until justified

- Native EDA, simulation, or automated technical approval.
- Full proprietary chip-design storage and secure commercial delivery.
- Payments, escrow, commissions, and licensing automation.
- Native course video hosting, assessment, and certification.
- Real-time messaging, social feeds, and video meetings.
- Manufacturing scheduling, instant quotations, and production tracking.

Each deferred capability needs a specific customer need, an owner, operating capacity, appropriate specialist review, and explicit release criteria before development begins.
