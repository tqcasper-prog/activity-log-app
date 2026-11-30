# Life & Health Planner — Product & Technical Specification

- Project: `tqcasper-prog/activity-log-app`
- Feature branch: `feat/life-health-planner-working-app`
- Status: Working app with incremental Supabase multi-user integration in progress
- Last updated: 2026-11-18

## 1. Product goal

Build a personal dashboard that helps the user plan daily life, compare planned time with actual time, track exercise, record meals and estimated nutrition, monitor body measurements, and receive transparent, practical recommendations.

The system must be usable on desktop and mobile. It should support Thai language and the user's current baseline schedule:

- Wake: 06:30
- Workday return home: approximately 18:00
- Dinner / buy food: 18:00–18:40
- Shower and rest: 18:40–19:20
- Exercise or recovery: 19:20–20:10
- Study: 20:20–21:05
- Games / personal time: 21:05–21:50
- Prepare for bed: 21:50–22:00
- Sleep: 22:00

These are editable defaults, not mandatory constraints.

## 2. Prototype implemented

### Files

- `public/index.html`: responsive single-page interface and client-side interactions.
- `server.js`: serves the `public` directory and exposes `GET /health`.

### Screens

1. **Overview** — quick summary of body weight, BMI, food energy, and logged hours.
2. **Schedule** — select a weekday; add, edit, delete, and move activities by changing their day.
3. **Time log** — enter date, category, description, and actual hours; review and delete entries.
4. **Nutrition** — add/edit/delete meals and enter estimated calories, protein, carbohydrate, and fat; show daily totals and basic rule-based suggestions.
5. **Body metrics** — record weight, height, waist, sleep duration, water intake, and notes; calculate BMI as a screening metric only.
6. **Reports** — switch between week/month/year views and show time and nutrition summaries.

### Prototype data handling

The prototype uses browser `localStorage` with the `lhp_` prefix. Data remains in the same browser profile on the same device, but is not synchronized, backed up, shared across devices, or protected by user accounts. Clearing browser data can erase it.

The report page currently uses the saved time-log entries for category totals. The month and year displays are early visual summaries and must be upgraded to use real dates and complete date-range aggregation before production.

Nutrition entries are manually entered estimates. No food database or barcode lookup is connected yet. Never present user-entered estimates as laboratory-accurate nutrition values.

## 3. Functional requirements for the production version

### 3.1 Schedule management

- Create, edit, delete, duplicate, and move an activity to another day.
- Support start and end time as structured values, not free-form text.
- Detect overlapping activities and warn the user; allow intentional overlaps with confirmation.
- Support one-off events and recurring weekly activities.
- Mark planned, completed, skipped, and rescheduled.
- Allow activities outside the default schedule without breaking other entries.
- Compare planned duration with actual time logs.
- Preserve user edits when templates or recommendations are updated.

### 3.2 Actual time tracking

- Log an activity, category, date, start/end time or duration, and optional notes.
- Categories: work, study, exercise, rest, daily life, travel, and custom categories.
- Permit multiple sessions for the same activity in one day.
- Calculate totals by day, week, month, year, category, and custom date range.
- Avoid double counting overlapping time logs; flag overlaps for review.
- Show planned versus actual time, unclassified time, and data completeness.

### 3.3 Exercise tracking

- Store exercise plan version, exercise name, instructions, sets, reps, rest, and progression criteria.
- Log actual sets, repetitions, duration, perceived effort, and optional pain/discomfort notes.
- Provide weekly review and gradual progression only when the user's logged performance and recovery support it.
- Rotate exercise variations deliberately; do not randomly change exercises every week.
- Include rest/recovery days and clear stop guidance for sharp pain, dizziness, or joint pain.
- Exercise recommendations must be conservative and must not diagnose injuries.

### 3.4 Nutrition

- Record meal date/time, meal type, food, serving size, and source of nutrition estimate.
- Store calories, protein, carbohydrate, fat, and optionally fiber, sodium, and micronutrients.
- Calculate daily totals and compare them with editable targets.
- Identify likely gaps and suggest food options that can fill them.
- Clearly label estimates and their confidence/source.
- Do not infer exact nutrients when serving size or recipe is unknown.
- Allow users to correct imported or suggested nutrition values.

### 3.5 Body metrics

- Record weight, height, waist, sleep duration, water intake, and optional user-defined measurements.
- Support dated history and trend charts.
- Calculate BMI only when height and weight are valid; label it as a screening measure, not a diagnosis.
- Do not estimate body fat or muscle mass without an appropriate measurement source.
- Keep health notes private and optional.

### 3.6 Reports and assistant summaries

- Week, month, year, and custom date ranges.
- Time-use charts by category and planned-versus-actual comparisons.
- Nutrition totals and averages, including energy and macros.
- Exercise adherence and performance trends.
- Body metric trends.
- Summaries must state the date range, missing data, and whether values are estimates.
- Recommendations should cite the data points and rules that caused the suggestion.
- Never invent missing measurements or claim that an AI model analyzed data it did not receive.

## 4. Recommended free-first architecture

Keep the current repository and its small Express application for this standalone project. Do not introduce an unrelated framework rewrite.

### Phase A — prototype (implemented)

- Node.js + Express static hosting.
- Plain HTML/CSS/JavaScript.
- Browser localStorage.
- Simple deterministic calculations and rule-based suggestions.
- No paid APIs, no API secrets, and no external AI calls.

### Phase B — multi-device persistence

Recommended candidate: **Supabase Free** (Postgres + Auth + Row Level Security).

Before connecting:
1. Create or select a Supabase project in the user's own account.
2. Confirm the current Free-plan quotas, inactivity/pause policy, backup limitations, and regional availability from official documentation.
3. Create SQL migrations and enable RLS on every exposed user-data table.
4. Associate every personal record with the authenticated user's immutable ID.
5. Write owner-scoped SELECT/INSERT/UPDATE/DELETE policies.
6. Never expose a service-role key in browser code or any `NEXT_PUBLIC_*` variable.
7. Use environment variables for server-side secrets.
8. Add export and delete-my-data flows.
9. Test cross-user isolation before using real personal data.

Suggested tables:
- `profiles`: user preferences, timezone, wake/sleep defaults, goals.
- `activities`: planned activity instances and recurrence metadata.
- `time_logs`: actual time sessions and category.
- `exercise_plans`: versioned plans and progression criteria.
- `exercise_sessions`: performed exercises, sets, reps, effort, notes.
- `food_entries`: foods, serving sizes, meal times, nutrition values, source.
- `body_measurements`: dated measurements and units.
- `daily_summaries`: optional cached aggregates; source records remain authoritative.

All tables containing personal data need an owner key and strict RLS. Do not use public/anonymous read policies for health or activity data.

### Phase C — recommendations without mandatory AI spend

Start with a transparent local/server-side rules engine. Examples:
- If actual study time is below the user's plan for several days, suggest a smaller achievable block rather than judging the user.
- If a nutrition target is not reached, suggest foods based on the remaining estimated macro needs and dietary restrictions.
- If exercise performance is improving and recovery is good, suggest a small progression; otherwise retain or reduce the load.
- If sleep is repeatedly shorter than the user's target, recommend adjusting the schedule rather than taking time from sleep.

An external AI provider is optional, not required for the core product. Free AI tiers and quotas can change, can require a payment method, and may impose rate limits. Do not make the app depend on a free AI quota for essential calculations. If an AI provider is added later:
- verify its current terms and free quota first;
- make AI assistance opt-in;
- send only the minimum necessary data;
- explain what data is sent and to which provider;
- never send health notes by default;
- keep deterministic calculations available when AI is unavailable;
- keep API keys server-side.

## 5. Data model conventions

- Store timestamps in UTC and retain the user's IANA timezone (default suggestion: `Asia/Bangkok`).
- Store date-only values separately from timestamps where appropriate.
- Store durations as integer seconds or minutes, not formatted display strings.
- Store units explicitly (kg, cm, kcal, g, ml).
- Store the nutrition source and whether a value is estimated, imported, or user-confirmed.
- Keep immutable creation timestamps and update timestamps.
- Prefer soft-delete only where recovery/audit is needed; provide permanent deletion for personal data on request.

## 6. Privacy and safety

This application may contain sensitive health and routine data.

- Collect only data needed for requested features.
- Make optional fields genuinely optional.
- Do not expose user data through public URLs, logs, analytics, or client-side secrets.
- Require authentication before cloud persistence.
- Enforce database access with RLS; UI hiding is not security.
- Provide data export and deletion.
- Clearly distinguish informational coaching from medical advice.
- Do not diagnose conditions, prescribe treatment, or encourage extreme dieting/training.
- If users report severe symptoms or concerning unintentional weight loss, advise professional assessment.

## 7. Acceptance criteria

- [ ] Activities can be created, edited, deleted, moved, and scheduled on any day.
- [ ] Actual time entries can be created and corrected independently of the plan.
- [ ] Week/month/year reports use real date ranges and do not double count overlaps.
- [ ] Meals can be recorded with portion sizes and estimated macros.
- [ ] Nutrition summaries explain missing or uncertain values.
- [ ] Body metrics are stored with dates and units.
- [ ] Exercise sessions record actual performance and recovery.
- [ ] Recommendations explain their evidence and do not invent data.
- [ ] Data persists after reload and can be exported.
- [ ] Cloud data is isolated per user by tested RLS policies.
- [ ] Mobile and desktop layouts work.
- [ ] Build, lint, tests, and manual regression checks pass.
- [ ] No unrelated app functionality is changed.

## 8. Current known limitations / next milestones

1. The prototype currently uses a free-form time string for schedule entries; convert to structured start/end times and add overlap detection.
2. Add real dates to time logs and meals; current prototype logs are day-of-week samples, not historical date records.
3. Improve reports to aggregate actual date ranges for week, month, year, and custom ranges.
4. Add exercise completion/performance history and progression rules.
5. Add data export/import before cloud migration.
6. Add Supabase only after the project owner has created/authorized the project and credentials are available.
7. Add an optional AI connector only after privacy and cost review.

## 9. Local development

```bash
npm install
npm start
```

Open `http://localhost:3000`.

Health check: `http://localhost:3000/health`.

No database credentials or paid API keys are required for the current prototype.


## 10. Implementation update — 2026-11-26

The working-app branch adds a first usable, browser-local implementation beyond the original prototype.

### Implemented in this branch

- Replaced the single inline prototype screen with a responsive Thai-language application shell and separate CSS/JavaScript files.
- Added date-aware daily activity records with structured start/end times, status values, edit/delete flows, and overlap warnings.
- Added actual-time entries with date, category, duration, and notes.
- Added a basic exercise library with instructions, target muscles, sets/repetitions, rest guidance, safety notes, and session logging.
- Added dated meal entries with serving description, estimated energy/macros, and source labels.
- Added dated body-measurement history and BMI screening calculation when height is supplied.
- Added week/month/year report range selection using real calendar boundaries and summaries from recorded data.
- Added editable nutrition targets, JSON export/import, and local data deletion.
- Added a dependency-free domain module and Node built-in test cases for date boundaries, duration, overlap detection, summaries, BMI, and legacy-data mapping.
- Replaced the placeholder `npm test` command with `node --test`.

### Data compatibility and privacy

- New records use the `lhp_v2` localStorage key.
- Existing `lhp_*` prototype keys are deliberately left untouched. They are not automatically migrated because the old time and meal records may not contain real dates; assigning dates automatically would corrupt historical reporting.
- Exported JSON is the supported backup mechanism in this branch.
- No cloud database, account system, external AI, analytics, or paid service is connected.

### Not yet complete / not yet verified

- Browser end-to-end tests, responsive manual QA, and real-device checks have not yet been run.
- GitHub Actions CI has not yet been verified.
- Per-occurrence editing for recurring weekly activities, activity duplication, richer charts, and full custom date ranges remain to be implemented.
- Time-log entries currently store durations rather than start/end intervals, so overlapping actual-time logs cannot yet be detected or de-duplicated.
- Existing prototype data is preserved but has no guided migration wizard yet.
- LocalStorage remains device/browser-specific; there is no cross-device sync or authenticated cloud backup.

This update is an incremental working baseline, not a claim that all M0–M7 acceptance criteria are complete.


### Gemini AI workout coach integration (2026-11-26)

- The Exercise page now calls a same-origin Vercel serverless endpoint at `POST /api/workout-coach`; the Gemini API key is read only from the server-side `GEMINI_API_KEY` environment variable and is never shipped to browser JavaScript.
- Default model: `gemini-3.5-flash-lite` (Gemini API Free Tier). An optional server-side `GEMINI_MODEL` variable can override the model.
- The endpoint sends the selected date, user message, up to six recent conversation turns, up to twelve recent workout records, the accepted plan for that date, and (when the profile sharing option is enabled) the training profile plus up to five body-measurement and seven readiness records. When sharing is disabled, profile/body/readiness data are omitted, but the message, conversation, workout history, and accepted plan are still sent because they are required for the coach request. Nutrition entries, unrelated life activities/time logs, and free-text readiness notes are not sent. Structured readiness fields and pain/discomfort fields remain available to support training-safety decisions.
- The endpoint validates and truncates inputs, restricts cross-origin browser requests, applies a best-effort per-instance IP rate limit, disables caching, and returns structured JSON. The key must be configured in Vercel Project Settings → Environment Variables; without it the API returns a clear configuration error.
- Gemini may return a proposed workout plan. The website displays the proposal but does not change the saved plan until the user explicitly confirms it. Accepted plans are stored in browser localStorage under `lhp_v2` as `workoutPlans`.
- Privacy notice: Google states that content submitted through the Gemini API Free Tier may be used to improve its products. Users should avoid including identifying details or highly sensitive health information. Free-tier availability and quotas can change; reaching a quota limit does not automatically switch the project to a paid tier.
- The coach is not a medical professional and must not diagnose conditions. It should recommend stopping exercise for concerning symptoms and suggest professional care where appropriate.
- Deployment and live AI verification require a user-created Gemini API key stored as a Vercel environment variable. No API key is committed to the repository.

### Workout planning assistant — previous local version (2026-11-26)

- The first implementation used a local keyword/rule-based helper to suggest training or recovery from saved sessions.
- That local-only conversational implementation has been superseded by the Gemini AI integration described below. The domain rule engine remains in the codebase for offline/reference use, but the Exercise page's chat now calls the server-side Gemini endpoint.
- The helper is not a medical assessment. Stop if pain, dizziness, or unusual symptoms occur and seek qualified care when symptoms are severe or persistent.


### Curated exercise evidence base (2026-11-27)

- Added the server-side static knowledge file `data/exercise-evidence.json`, versioned and reviewed on 2026-11-27. It contains evidence principles, a controlled beginner exercise catalog, source metadata, limitations, and explicit coverage gaps.
- Primary programming evidence: ACSM 2026 Position Stand / overview of 137 systematic reviews and more than 30,000 participants (PubMed PMID 41843416; DOI 10.1249/MSS.0000000000003897).
- Public-health frequency context: WHO 2020 physical activity and sedentary behaviour guidelines.
- Technique guidance for selected home exercises: NHS strength-exercise guidance, reviewed 28 February 2024.
- The API includes the curated evidence subset in the Gemini prompt. Gemini must choose only catalog exercise IDs and cite only source IDs supplied by the server. The API resolves all source titles, years, organizations, and URLs from the trusted local file; model-generated URLs and invented references are not accepted.
- Each recommended exercise can display its selection rationale and validated reference links. Plan-level guidance and technique instructions are labelled separately so a general resistance-training review is not misrepresented as a trial of a specific exercise.
- The no-equipment catalog has a known limitation: it does not yet provide a sufficiently loaded pulling exercise for back development. The assistant must disclose this gap rather than claiming a non-pulling movement replaces rows or pulldowns.
- The evidence library is curated and versioned, not a live literature search. It must be reviewed and updated manually when authoritative guidance changes. Evidence applies to the population and outcomes described by each source and does not replace individual assessment or medical advice.


### Multi-user authentication, cloud data, quota controls and expanded exercise catalog (2026-11-27)

- Created a separate Supabase project for Life & Health Planner in Singapore; it is not the Supabase project used by the learning website.
- Added email/password authentication through Supabase Auth with persistent browser sessions. The browser receives only the project URL and publishable key; no service-role/secret key is sent to the client.
- Added a sign-in/sign-up gate, password-reset request, account status check, sign-out, and a profile lookup. New profiles are members by default; the explicitly allowlisted initial administrator email is promoted by the database signup trigger.
- Personal application state is stored in `public.user_app_data`, keyed by authenticated user ID and protected by RLS. First-login import asks before copying old local data; the original browser copy is retained. Cloud writes are scoped to the current authenticated account.
- Added an admin panel backed by database RPCs for member listing, daily/monthly Gemini quota limits, enable/disable, and account suspension. Authorization is enforced in database functions, not by hiding UI controls.
- The Gemini endpoint now validates the Supabase access token with Auth, reads the shared exercise catalog through the caller's authenticated context, reserves quota atomically before calling Gemini, and refunds the reservation if the provider fails. It does not trust a client-supplied user ID.
- Added `public.exercise_catalog` with RLS and admin-only management. It is a shared reference catalog; personal plans and workout logs remain per-user.
- Seeded 67 starter exercises across 11 equipment categories: bodyweight/home options, resistance bands, dumbbells, kettlebells, barbells, cable stations, selectorized machines, Smith machine, pull-up bars, and cardio machines. The first dataset contains 57 resistance exercises and 5 cardio entries; remaining entries include core and movement work.
- Catalog records include Thai and English names, movement pattern, target muscles, equipment, difficulty, exercise type, setup, steps, breathing, common mistakes, cautions, progressions, regressions, and evidence notes. The 67-entry dataset is a starter library, not an exhaustive global catalog. Several entries have generic technique notes and are explicitly marked as not yet expert-reviewed; they must not be represented as exercise-specific research evidence.
- The existing curated evidence library remains separate from the broad catalog. Only evidence source IDs actually present in the reviewed evidence file may be cited; an empty source list means no specific source citation is claimed for that exercise.
- Vercel environment variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` were added for Production, Preview, and Development. `GEMINI_API_KEY` remains server-side.
- Current verification: Supabase catalog table created with RLS and 67 rows verified by SQL; security advisor reviewed. Preview deployment was built from the working branch, but full browser-based signup/login, cross-user isolation, email confirmation, admin quota interaction, and live Gemini calls still require end-to-end verification before production release.
- Important setup consideration: Supabase Auth email confirmation and password-reset redirects must allow the deployed site URL in Auth URL Configuration. Verify the Site URL and Redirect URLs before inviting other members.


### Account center and website preferences (2026-11-27)

- Added a dedicated account center accessible from the signed-in header and main navigation.
- Account center shows the signed-in email, display name, account role and creation date; allows updating the display name through the owner-scoped `profiles` update policy and changing the password after re-entering the current password.
- Account center summarizes the user's body-measurement, workout, meal, activity and time-log history; shows recent body measurements and recent sign-in/sign-out events from `user_login_history`.
- Expanded website settings with system/light/dark theme, font size, content width, compact/comfortable density, and reduced-motion preference. Settings are stored inside the authenticated user's `user_app_data` record and follow the account across devices.
- No database schema change was needed. The implementation reuses existing profile and login-history tables and their owner-scoped RLS policies. It does not alter roles, account status, quota settings, authentication provider settings, or production configuration.
- Verification performed: JavaScript syntax checks via the project test script are now included for `public/auth.js`; full browser end-to-end tests remain required for profile/password updates and responsive visual QA.


## 11. Personal Health Center — implementation baseline (2026-11-30)

### Product scope

The Personal Health Center adds a Thai-first health overview with a simple white 2D human silhouette, front/back views, selectable body regions, nutrition progress against user-defined targets, sleep and readiness logging, activity summaries, and cautious system-level context cards.

### Reuse existing records — no duplicate health tables

The feature reads and writes the existing version-2 user_app_data.data JSON document:

- measurements: weight, height, waist, water, resting pulse, and legacy sleep measurements.
- meals: existing meal entries and estimated calories/macronutrients.
- workouts / workoutPlans: existing performed sessions and accepted plans.
- readinessLogs: existing daily sleep/recovery records; the Health Center extends records with optional bedtime, wake time, sleep quality, and water fields.
- timeLogs: existing actual activity durations.

No new Supabase table, migration, paid service, or external AI call is required for the initial Health Center. The current user_app_data owner-scoped RLS remains the persistence boundary. Readiness sleep entries take precedence over legacy measurement sleep on the same date to avoid counting the same night twice.

### Calculation and interpretation rules

- Sleep duration is calculated from bedtime and wake time when both are provided; overnight sessions are supported. Adults are generally advised to get at least 7 hours regularly, but this is a population-level reference, not an individual diagnosis.
- Nutrition totals use only saved meal entries. Comparisons are shown only when the user has configured a target. Missing food details are not treated as nutrient deficiency.
- Workout counts use recorded sessions. Movement minutes use time logs categorized as exercise; duration alone does not establish moderate/vigorous intensity.
- BMI is shown only as a screening calculation from recorded weight and the latest available recorded height.
- Hydration is shown as recorded intake only; no universal personal water target is inferred.
- The 2D silhouette is a navigation aid. Highlighting a selected body region does not indicate disease, damage, or a nutrient deficiency.
- Cards for organ systems show related lifestyle indicators and explicitly state when direct clinical measurements are unavailable. The app does not infer heart, neurological, digestive, immune, respiratory, bone, or metabolic disease from routine logs.

### Initial implementation and remaining work

- [x] Add a pure health-analysis module with seven-day summaries and sleep de-duplication.
- [x] Add automated unit tests for sleep duration, duplicate sleep precedence, date-window aggregation, and unknown-data handling.
- [x] Add a 2D front/back white body silhouette with selectable regions.
- [x] Add daily sleep/readiness entry using the existing readinessLogs collection.
- [x] Add summaries for nutrition, exercise, body measurements, and relevant system indicators.
- [ ] Verify the complete browser workflow (save, reload, edit, and cross-device account sync).
- [ ] Run full regression tests and responsive accessibility checks on Preview.
- [ ] Expand data-entry options for activity type/intensity and optional clinical measurements only if the user explicitly requests them.

The feature is an informational wellness aid and is not a substitute for clinical assessment. Missing measurements must remain labelled as unknown, never as a confirmed health problem.


### Personal Health Center — reference-range charts (2026-11-30)

- Added a chart-based assessment panel to the Health page. It classifies sleep against the general adult 7–9 hour reference and BMI against the general adult screening range 18.5–24.9; values outside those ranges are labelled below/above reference, not as diagnoses.
- Nutrition rows compare recorded daily calories, protein, carbohydrates, and fat only against targets the user has configured. They are explicitly described as personal-goal comparisons, not universal clinical standards.
- Activity duration and hydration are displayed as recorded values but remain “not assessed” because the existing records do not consistently include intensity or an individualized hydration target.
- Missing data and insufficient sleep records remain “not assessed”; they are never silently treated as normal or deficient.


### Six-axis health radar chart (2026-11-30)

- Added a separate six-axis radar chart for sleep, nutrition goal adherence, BMI screening range, strength-training days, self-reported recovery, and hydration.
- Scores are normalized to 0–100 only for the dimensions with a defensible existing target/reference. Hydration remains unscored without a personal target; missing data remains blank rather than being treated as zero.
- The radar polygon is filled only when all six axes have values. When one or more axes are unknown, only adjacent known points are connected and the missing dimensions are listed as unavailable.
- This is a lifestyle tracking visualization, not a medical score or diagnosis.


## AI health feedback panel (2026-11-30)

The Personal Health Center includes an explicit user-triggered Gemini health-review panel in the previously unused left-column space. It reuses the authenticated /api/workout-coach endpoint and existing account Gemini quota reservation/refund flow; no new paid service, API key, Supabase table, or quota system is introduced.

- The review compares available data with general adult reference criteria: sleep 7–9 hours, BMI 18.5–24.9 as a screening range, and physical-activity guidance of 150–300 moderate or 75–150 vigorous minutes weekly plus muscle strengthening on at least 2 days.
- Logged activity minutes are not treated as meeting the physical-activity guideline unless intensity/type is known. Nutrition is compared only with the user's configured targets when the separate nutrition-sharing permission is enabled. Hydration is not judged against a universal target.
- The panel requires the existing training-profile permission to share data with Gemini. It sends only aggregated health indicators for the selected date/window, not account name or identifying details. Food/macronutrient totals and personal nutrition targets are sent only when shareNutritionWithGemini is enabled.
- The user explicitly starts each analysis; results are not automatically requested on page load and are not persisted as a new health record.
- AI output must distinguish general references from logged observations, identify missing data, offer practical steps, and avoid medical diagnosis or unsupported deficiency/organ-health claims.


### Save reliability audit and hardening (2026-11-30)

- Audited all app data-entry handlers. Multiple pages shared a save helper but did not individually roll back in-memory changes when cloud persistence failed; this could leave unsaved values visible until reload.
- The shared save helper now keeps the last confirmed cloud snapshot and restores it after the latest failed save. Queued saves retain ordering and an earlier failed request cannot roll back a newer pending change.
- Supabase writes now request the persisted row back through the authenticated user's existing SELECT policy and verify the returned owner ID before reporting success. The local backup is updated only after Supabase confirms the upsert; a failed cloud write no longer overwrites the backup with unconfirmed data.
- The Health Center sleep/readiness form validates the selected ISO date before changing the record.
- No table, schema, RLS policy, authentication setting, or existing user record was changed.
- Verification status: source-level syntax and regression checks are required before Preview deployment; production remains unchanged until explicit approval.
