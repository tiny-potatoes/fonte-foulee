# Fonte & Foulée 🏋️⚡

A web app (PWA) for tracking **weight training** and **sprint** work, with automatic progressive overload, body tracking (weight, BMI, body measurements), weigh-in reminders and an AI coach.
No account, no server: **each person's data stays on their own phone.**

---

## 1. Put it online for free (GitHub Pages) – 5 minutes

1. Create a GitHub account (and **turn on two-factor authentication**: Settings → Password and authentication).
2. Click **New repository** → name it, for example, `fonte-foulee` → **Public** → *Create repository*.
3. Click **uploading an existing file**, then drag **everything in this folder** onto the page (the `css`, `js` and `icons` folders, plus `index.html`, `sw.js`, `manifest.webmanifest`, `.nojekyll`). Click *Commit changes*.
   > Hidden files: if `.nojekyll` doesn't show up, it doesn't matter, the app works without it.
4. **Settings → Pages** → *Source*: `Deploy from a branch` → Branch `main` / `/ (root)` → *Save*.
5. After 1–2 minutes your app is live at:
   `https://YOUR-USERNAME.github.io/fonte-foulee/`

Send that link to your friend: **each of you installs it on your own phone**, and each person's data stays separate.

## 2. Install it on your phone

- **iPhone (Safari)**: open the link → Share button → **Add to Home Screen**.
- **Android (Chrome)**: open the link → ⋮ menu → **Install app**.

Once installed, it opens full-screen like a regular app and works **offline**.

## 3. Features

| Tab | Contents |
|---|---|
| **Home** | Greeting with your first name, weight, BMI, sessions this week, next sprint, quick actions, weigh-in banner |
| **Muscu** | Log a session: exercise, kg, reps, RPE, ✓ for each set, automatic **rest timer**. Every exercise shows **today's target** (progressive overload). History, 1RM chart, records |
| **Sprint** | **Plan ahead**: distances, reps, intensity %, start type, suggested rest. **Target times** worked out from your records. Log your times (gap vs. target, km/h), records per distance |
| **Body** | Profile card (age, height, weight, **BMI** with scale, healthy weight range, waist-to-height ratio, base metabolism, estimated daily expenditure). **Weight** (chart + trend in kg/week), **Measurements** (8 measurements), **Reminders** |
| **Coach** | A language model analyzes all your data and gives you concrete advice |

### Progressive overload: how it works (double progression)
Each exercise has a rep range (e.g. 6–10 for bench press) and a weight increment (e.g. +2.5 kg).
1. Same weight → you aim for **+1 rep per set** each session.
2. Every set reaches the top of the range (and you weren't at failure, RPE < 10) → **+increment**, back to the bottom of the range.
3. 3 sessions at the same weight without gaining reps → **stagnation → −10 % deload**, then you work back up.

You can change the range and increment of any exercise (Muscu → Exercises → tap the exercise).

### Sprint: target times
- Target = record ÷ intensity (e.g. record 4.25 s at 95 % → target 4.47 s).
- No record at that distance? It's **estimated** from your nearest distance.
- Suggested rest: about 1 min per 10 m at maximum intensity, less at sub-maximal pace.
- Start with a **"Time trial"** session to set your reference times.

### Reminders (weigh-in + waist measurement 3× a week)
A website hosted for free can't send notifications when it's closed (that needs a server). The reliable solution: **Body → Reminders → "Add to my calendar (.ics)"**. That puts a recurring event (Mon/Wed/Fri at 8:00 by default, adjustable) in your phone's calendar, and the calendar notifies you. Inside the app, a banner reminds you on weigh-in days.

## 4. AI coach

Two ways to use it:
- **Free**: "Copy prompt" → paste it into Claude or ChatGPT.
- **Built-in**: create an API key at <https://console.anthropic.com> (pay as you go, a few cents per analysis — **set a monthly spending limit**), paste it into Coach → "Connect to Claude".
  - The key is stored **only on your phone** (encrypted if you turn on the lock code) and is sent only to `api.anthropic.com`.
  - Each person uses their own key. Never put a key in the GitHub code.
  - Your first name is never sent to the AI. You can see exactly what gets sent ("What the coach receives").

## 5. Security

- **No server, no database**: nothing to hack remotely, no central data leak possible. GitHub only hosts the code (public), never your data.
- **Strict CSP** (Content Security Policy): no external scripts, no CDN, no inline scripts; network connections are allowed only to the site itself and the Claude API.
- **XSS protection**: nothing you type is ever interpreted as HTML/JS (the interface is built node by node, never with `innerHTML`).
- **Imports validated** field by field (types, ranges, formats, size).
- **Lock code** (Settings): encrypts all data with **AES-256-GCM**, key derived with **PBKDF2-SHA256, 600,000 iterations**, with brute-force throttling. Use 6+ characters. ⚠️ A forgotten code = lost data.
- No trackers, no analytics, `no-referrer`.

**Back up regularly** (Settings → Export): if you clear Safari/Chrome data, local data is deleted.

## 6. Customize

- **App name**: `APP_NAME` at the top of `js/app.js`, plus `<title>` in `index.html` and `manifest.webmanifest`.
- **Colors**: CSS variables at the top of `css/app.css` (`--lime`, `--orange`…).
- **Exercises**: the `PRESETS` list in `js/logic.js` (or create them straight from the app).
- After changing a file, bump `CACHE` in `sw.js` (e.g. `fonte-v1.0.1`) so phones pick up the update.

## Structure
```
index.html            entry page + CSP
css/app.css           design
js/app.js             screens & navigation
js/logic.js           overload, BMI, sprint calculations
js/store.js           local storage, encryption, validation
js/coach.js           AI coach (context + Claude API)
js/charts.js          SVG charts
js/util.js            DOM helpers, icons, formats
sw.js                 offline mode
manifest.webmanifest  installable app
```
