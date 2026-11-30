# Demo script: 15-minute walkthrough

**Written:** 2026-11-29; **updated** 2026-11-30 (the two reports are seeded, only the remediation is live; Pixel mirrored with scrcpy). **For:** the presenter of the client demo. One presenter, web as the **System Administrator** for speed and the phone as the **Resident Supervisor**; every step says aloud **who does it in real life**. Longer version and recovery table: [demo_script.md](demo_script.md); logins: [demo_accounts.md](demo_accounts.md).

**The demo project is Demo 4: LOT 1 BATCH 6 (2026)**, "Construction of a Block of Two (2) Classrooms with Office & Store at LGEA Primary School, Ikoyi" (Direct Intervention, Lagos, Eti-Osa; contractor Lagoon City Contractors Ltd), seeded by the demo overlay (story 19 in `server/src/db/seedDemoOverlay.ts`). Its boundary covers **all of Ikoyi (Banana Island included) and Victoria Island**, with a margin to the west edge of Lekki Phase 1 (plus 100 m): the follow-up photo must be taken there, as a photo outside the boundary blocks Submit. The phone's **Fill this page** button exists only in the field app's demo build.

## Running order

| # | Part | Time | Web or phone | Real actor(s) named |
| :--- | :--- | :--- | :--- | :--- |
| – | Opening line | 0:20 | – | – |
| A | Needs assessment: your cycle, your people | 4:40 | Web | Procurement Officer, M&E Officer, Director Physical Planning, Quantity Surveyor, Steering Committee, Executive Secretary, Finance Officer; SUBEB side |
| B1 | The project in Execution | 0:40 | Web | – |
| B2 | The supervisor's reports and the finding | 1:30 | Web | Resident Supervisor, M&E Officer |
| B3 | Ask for a follow-up | 0:45 | Web | M&E Officer |
| B4 | The fix is checked on site (live, or told) | 1:30 | Phone | Resident Supervisor |
| B5 | Accept, finding closed, work phase verified | 1:15 | Web | M&E Officer |
| B6 | Start completion and handover | 1:00 | Web | Director, Physical Planning |
| – | Close: the project file in one click | 0:20 | Web | – |
| | **Total** | **12:00** | | 3 minutes spare for questions |

---

## Before you start

| When | Do |
| :--- | :--- |
| Seed day | Reseed (`cd server && SEED_PROFILE=ubec-demo npm run prisma:seed`) on the demo day or the day before (the reports are 9 and 2 days before the seed day; the work phase ends 2 days after it), take a `pg_dump` snapshot, rehearse, restore the snapshot. Done for 30 Nov 2026: `../insite_db_backups/insite_assurance_2026-11-30_demo-ready-demo4-wide.dump` (boundary widened to all of Banana Island) (reset: stop the API, `npm run demo:restore` in `server/`, `npm run dev`; then sign out and in on the phone). |
| Phone | The **Pixel 7**, not the emulator (real GPS and camera). Field app **demo build** installed on it, location on, plugged into the laptop by USB, mirrored with **scrcpy** (setup below). Be in Ikoyi or Victoria Island. |
| 15 min before | Web signed in as `admin@ubec.test` on **Needs assessment**, cycle "Direct Intervention 2027". Second tab: LOT 1 BATCH 6 (2026) → Overview. Third tab: LOT 1 BATCH 1 (2026) → Monitoring → Findings (the fallback). |
| 15 min before | Phone signed in as **Musa Danladi, Resident Supervisor** (Demo accounts), scrcpy window open on the laptop, placed where the meeting's screen share shows it beside the browser. |
| 15 min before | Laptop: no sleep, no sign-in rehearsals (20 sign-ins per 15 minutes). Close other apps that notify; phone on Do Not Disturb. |

### Phone on the laptop screen (scrcpy, once)

1. Laptop: install scrcpy (`winget install scrcpy`, or the zip from the [scrcpy releases](https://github.com/Genymobile/scrcpy/releases)); it brings `adb`.
2. Pixel: **Settings → About phone → Build number** (tap 7 times) → **Developer options → USB debugging** on. Plug in, accept "Allow USB debugging" on the phone.
3. Install the demo build on the Pixel: `cd mobile && npx expo run:android --device` (pick the Pixel), with `EXPO_PUBLIC_DEMO_MODE=true` in `mobile/.env`.
4. Let the phone reach the laptop's API and Metro over the cable (works without Wi-Fi): `adb reverse tcp:4000 tcp:4000` and `adb reverse tcp:8081 tcp:8081`, and set `EXPO_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1` in `mobile/.env` before starting Metro. (Alternative: phone and laptop on the same Wi-Fi, no `.env` change; the app finds the API from Metro's address.) Run `adb reverse` again after every replug.
5. Mirror: `scrcpy --stay-awake --window-title "Field app"`. Share the whole screen (or the scrcpy window) in the meeting. You can tap on the phone itself (needed for photos) or click in the window.

---

## Opening line (0:20)

> "Two things in fifteen minutes: that your needs assessment cycle runs on the platform with the same people doing the same steps, and then one project from execution to handover, including the site side on the phone."

---

## A. Needs assessment: your cycle, your people (4:40)

Do not explain the process: they own it. Point at **who** did each step. Every screen below is read-only except the optional A5.

| Step | Show | Say (actor named) |
| :--- | :--- | :--- |
| A1 (0:40) | **Needs assessment** → cycle **Direct Intervention 2027** → **Cycle timeline** (the dates), then the **Proposed projects** table: stages and statuses. | "This is the 2027 Direct Intervention cycle on your calendar. Every proposed project sits at the stage it would sit at on paper." |
| A2 (1:40) | Open **2027-DI-001** (at Funding) → **History** tab, top to bottom. Then the **Validation** tab (desk review and site verification) and **BoQ & costing** (rates against the costing standard). | "One proposed project, every hand it went through: the **Procurement Officer** uploaded the needs assessment; the **M&E Officer** validated it, with a site verification done on the phone; the **Director, Physical Planning** reviewed the design; the **Quantity Surveyor** costed it against your costing standard. The same person cannot validate and cost the same proposal: the platform enforces your separation of duties." |
| A3 (1:00) | Back to the cycle → **Prioritisation** tab (members' scores, ranking, funding line), then **Approvals** (the portfolio's chain and the approval memo). | "The **Steering Committee** scored independently: no member sees another's scores until the chair closes scoring. The **Executive Secretary** chairs it and approved the portfolio here, with the memo on file." |
| A4 (0:40) | Switch the cycle picker to **Matching Grants · Kano 2027** → **BEAP** tab (in UBEC review). | "The State's side is the same: the **SUBEB** prepared and validated its proposals and built its BEAP; it now waits for UBEC's **Director, Physical Planning**, then the **Executive Secretary**." |
| A5 (0:40) | Back to **Direct Intervention 2027** → **Funding**: three proposals wait for the appropriation. *Optional, live (1 min more):* import `16 Appropriated schedule 2027.xlsx` (see [demo_script.md](demo_script.md) 0.5): three draft projects appear. | "When the **Finance Officer** records the appropriation, funded proposals become draft projects, with their sites, facilities and BoQ carried over: nobody retypes them. Here is one from last year's cycle, now on site." → open **Demo 4** (Portfolio, or its converted 2026 proposal → **Open the project**). |

**If asked who else is involved:** the role catalogue slide (14 roles) in [slides_outline.md](slides_outline.md) slide 3.

---

## B. One project, execution to handover (6:40)

**Demo 4, LOT 1 BATCH 6 (2026), as seeded:** kick-off held 50 days ago and every contract milestone before completion done (stage **Execution**). One site (LGEA Primary School, Ikoyi), one facility unit (block of two classrooms with office & store), one work phase "Roof and finishes complete" ending 2 days after the seed day, one interim payment (35 %). Two routine reports by **Musa Danladi**, both approved by the **M&E Officer**: a clean one 9 days before the seed day (85 %) and one 2 days before it (100 %, "PPE worn by all workers: No") that raised a **Minor** finding, still open.

### B1. The project in Execution (0:40) · Web

**Show:** Demo 4 → **Overview**: stage bar (kick-off and mobilisation done, **Execution** current), headline tiles (100 % complete, open findings 1), **Progress** tab: the progress curve and progress by facility.

**Say:** "Kick-off held, the contractor mobilised and confirmed on site. The works are complete on the latest report, with one work phase ending this week, and one open finding."

### B2. The supervisor's reports and the finding (1:30) · Web · **Resident Supervisor**, **M&E Officer**

**Show:** **Monitoring** → the two routine visits (Calendar view if you want the plan). Open the latest → the **monitoring report**: answers, photos with their stamps (time, place, the direction the camera faced), check-in inside the boundary, "PPE worn: No" with the officer's comment and photo, and who approved it. Then the **Findings** tab: the **Minor** finding.

**Say:** "The **Resident Supervisor** filed these from site on the phone: photos come from the app's camera only, stamped and signed by the phone, and without signal the report waits and sends itself later. The **M&E Officer** approved it; whoever submits can never approve, and only approved reports move progress. Approving raised this finding from your own form rule, and the contractor was emailed a summary."

### B3. Ask for a follow-up (0:45) · Web · **M&E Officer**

**Show:** **Monitoring → New monitoring visit**: kind **Ad hoc**, today, officer **Musa Danladi** → save → **Publish**. Open it: its form carries **Follow-up check: PPE worn by all workers. Rectified?**

**Say:** "The **M&E Officer** asks for a follow-up. Every open finding travels into the next visit's form as a follow-up check, so it cannot be forgotten. An unresolved finding escalates on its own after the set number of days."

### B4. The fix is checked on site (1:30) · Phone · **Resident Supervisor**

**Live (if the phone is quick):**
1. Pull down on Home → the new **Ad hoc** visit → open → **Check in**.
2. **Follow-up checks** tab: **Rectified? Yes** → take the photo (required for Yes). On the other tabs tap **Fill this page** and take any photo a page asks for.
3. **Review** → **Fill this page** → **Submit**.

**Told (if it is slow: switch at any point, do not wait):** "On site the supervisor opens this visit, answers 'Rectified? Yes' with a photo of the workers in PPE, and submits; a 'No' would need a comment and keep the finding open." Then show LOT 1 BATCH 1 (2026) → **Monitoring → Findings**: the same PPE finding, **Resolved** by its follow-up visit, and that visit's report. Skip B5 step 1 and go to step 2.

**Say:** "The supervisor confirms the contractor fixed it, with a photo as proof."

### B5. Accept, finding closed, work phase verified (1:15) · Web · **M&E Officer**

1. *(If B4 was live)* Monitoring → the ad hoc visit → **Approve**. **Findings** tab: the finding is **Resolved**, with the follow-up visit as its evidence.
2. **Cycle → BoQ & work phases** → work phase 1 → **Verify** → **Met**, note "Works complete before the end date" (asked for because it is verified early).

**Say:** "Approved: the finding closes itself. The **M&E Officer** then verifies the work phase against its deliverables; that verification drives the schedule status you see on the portfolio."

### B6. Start completion and handover (1:00) · Web · **Director, Physical Planning**

**Show:** **Overview** → the banner "When the works are complete: start the handover." → **Start the handover**. The stage bar moves to **Completion & handover**. Then **Cycle → Completion & handover**: the **Certificate** tab (signatories by role; the beneficiary's signature from the signed paper copy) and, under Monitoring, the **Final evaluation** visit the platform proposed by itself.

**Say:** "The **Director, Physical Planning** starts the handover. The platform proposes the final evaluation. The Certificate of Completion cannot be drafted until that evaluation is approved, then it is signed by each role in turn, and the beneficiary's signed copy is recorded. The defects liability period and retention follow from there."

---

## Close (0:20) · Web

**Show:** Overview → **Export report** → Download PDF (all sections). Open it for five seconds.

**Say:** "Everything you saw, in one document: progress, money, monitoring reports, findings and the documents, each linked back to the platform."

---

## Recovery

| Problem | Recovery |
| :--- | :--- |
| Anything on the phone is slow or stuck | Switch to "Told" in B4 at once: the fallback tab (LOT 1 BATCH 1 (2026)) holds the same finding raised and resolved. |
| Submit blocked with "outside the boundary" on a photo | The phone is outside Ikoyi and Victoria Island: retaking will not help. "Told" in B4. |
| The ad hoc visit is not on the phone | Pull down on Home; check on the web that it is **published**, dated today and assigned to Musa Danladi. Still missing: "Told". |
| The phone cannot reach the API | `adb reverse tcp:4000 tcp:4000` again (after a replug), or the same Wi-Fi as the laptop; meanwhile "Told". |
| scrcpy shows nothing | `adb devices` must list the Pixel as `device` (accept the USB debugging prompt); replug, run scrcpy again. |
| A photo does not upload (no signal) | The report waits in the Outbox and sends itself later: say so (it is the offline point), and "Told". |
| New monitoring visit has no follow-up check | The finding is not open (resolved in a rehearsal): restore the snapshot; or "Told". |
| Verify asks for a note | Expected: the work phase has not ended; type the note. |
| Anything else hangs | Restart the API (`npm run dev` in `server/`); the snapshot has the starting state. |

## Words to use

Needs assessment cycle · Proposed project · Site verification · Steering Committee · Funding line · Appropriation · BEAP · Monitoring visit · Monitoring report · Finding · Follow-up check · Rectified · Work phase (never "sprint" or "milestone") · Stage of the project cycle (Execution, Completion & handover) · Certificate of Completion · Defects liability period.
