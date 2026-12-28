# Heal Track — Personal Health Tracker (Device-Only Preview)

Your calm personal health tracker built with pure HTML, CSS, and JavaScript — no build step required.

## Files Included
- `index.html` — Main app page
- `styles.css` — Design system & responsive styles
- `app.js` — Local storage, daily trackers, manual lab value guide, reminders, and Maya (rule-based wellness guide)
- `vercel.json` — Clean URL routing for Vercel (`/`, `/today`, `/records`, `/chat`)
- `README.md` — This guide

## Honest V1 Capabilities & Limits
- **Local-only profiles (no passwords, no cloud sync):** Create a local profile using just your first name to save data inside this browser (~5 MB limit). Without a local profile, nothing is saved on refresh. Real cloud accounts with proper server-side password security are planned for V2.
- **No automatic PDF reading:** Uploaded PDFs/images are stored purely for safekeeping inside your browser. Lab values are **entered manually** (with editable units and low/high ranges to match your own lab printout, plus the general source shown for each preset).
- **Maya is a rule-based wellness guide (not a doctor, no cloud AI yet):** Built-in scripts run locally inside your browser to summarize your logged data and share general habit notes.
- **Inline disclaimers everywhere:** Every timing card, lab note, and Maya reply states: *"General info, not medical advice. Confirm with your doctor."*
- **Daily browser reminders:** Enable optional browser notifications for water, walk, supplements, and wind-down while the Heal Track tab is open. Phone push / WhatsApp reminders are planned for V2.
- **Backup nudge:** Prompts you to export a `.json` backup regularly so browser-only data isn't lost if history is cleared.

## How to Open Locally
1. Open `C:\Users\krishna sai\.gemini\antigravity\scratch\heal-track`
2. Double-click **`index.html`** (uses hash links `#/today`, `#/records`, `#/chat` when opened as a local file; uses real URLs `/today`, `/records`, `/chat` when hosted on Vercel).

## Hosting on GitHub + Vercel
Upload all 5 app files (`index.html`, `styles.css`, `app.js`, `vercel.json`, `README.md`) into your `heal-track` GitHub repo. Vercel will automatically serve `/`, `/today`, `/records`, and `/chat` with zero 404 errors.

## Safety Notice
Heal Track is a personal habit organizer — not a medical device, clinic, or emergency service. For emergencies, call local emergency services immediately (**112 / 108** in India, **911** in US/Canada, **999** in UK) or go to the nearest hospital.
