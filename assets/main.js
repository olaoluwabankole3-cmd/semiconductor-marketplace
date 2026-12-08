"use strict";

// A local interaction preview only. There is intentionally no signup endpoint,
// localStorage, analytics, email service, or other persistence in this release.
const year = document.getElementById("year");
const form = document.getElementById("waitlist");
const fields = document.getElementById("preview-fields");
const feedback = document.getElementById("feedback");

year.textContent = String(new Date().getFullYear());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  feedback.textContent =
    "Preview complete. You have not joined a waitlist, and nothing was sent or saved. Registration will open in a future update.";
  form.reset();
});

// Keep the form inert when this script is blocked, fails to load, or JavaScript
// is disabled. Enable it only after its submit handler has been attached.
fields.disabled = false;
