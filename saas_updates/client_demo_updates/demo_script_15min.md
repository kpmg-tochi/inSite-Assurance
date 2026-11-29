# Demo script: 15-minute walkthrough

**Written:** 2026-11-29. **For:** the presenter of the client demo. One presenter, web as the **System Administrator** for speed and the phone as the **Resident Supervisor**; every step says aloud **who does it in real life**. Longer version and recovery table: [demo_script.md](demo_script.md); logins: [demo_accounts.md](demo_accounts.md).

**The demo project is Demo 4: LOT 1 BATCH 6 (2026)**, "Construction of a Block of Two (2) Classrooms with Office & Store at LGEA Primary School, Ikoyi" (Direct Intervention, Lagos, Eti-Osa; contractor Lagoon City Contractors Ltd), seeded by the demo overlay (story 19 in `server/src/db/seedDemoOverlay.ts`). Its boundary covers **all of Ikoyi and Victoria Island** (plus 100 m), so the phone must be there when you take the photos: a photo outside the boundary blocks Submit. The phone's **Fill this page** button exists only in the field app's demo build.

## Running order

| # | Part | Time | Web or phone | Real actor(s) named |
| :--- | :--- | :--- | :--- | :--- |
| – | Opening line | 0:20 | – | – |
| A | Needs assessment: your cycle, your people | 4:40 | Web | Procurement Officer, M&E Officer, Director Physical Planning, Quantity Surveyor, Steering Committee, Executive Secretary, Finance Officer; SUBEB side |
| B1 | The project in Execution | 0:40 | Web | – |
| B2 | Monitoring report from site | 2:30 | Phone | Resident Supervisor |
| B3 | Review the report: a finding is raised | 1:00 | Web | M&E Officer |
| B4 | Ask for a follow-up | 0:45 | Web | M&E Officer |
| B5 | The contractor's fix is checked on site | 1:30 | Phone | Resident Supervisor |
| B6 | Accept, finding closed, work phase verified | 1:15 | Web | M&E Officer |
| B7 | Start completion and handover | 1:00 | Web | Director, Physical Planning |
| – | Close: the project file in one click | 0:20 | Web | – |
| | **Total** | **14:00** | | 1 minute spare for questions or a slow upload |

---

## Before you start

| When | Do |
| :--- | :--- |
| Day before | Reseed the demo database (`cd server && SEED_PROFILE=ubec-demo npm run prisma:seed`), take a `pg_dump` snapshot, rehearse once end to end, restore the snapshot. Dates follow the seed day, so do not seed earlier than the day before. For a demo on 30 Nov 2026 this is done: snapshot `../insite_db_backups/insite_assurance_2026-11-29_demo-ready-demo4.dump` (restore steps in [demo_accounts.md](demo_accounts.md)). |
| Day before | Phone: field app **demo build** (`EXPO_PUBLIC_DEMO_MODE=true`), location on, screen shared. The demo is remote: the phone must reach the API (same network as the laptop, or the API on an address the phone can reach). Stand in Ikoyi or Victoria Island for the photos. |
| 15 min before | Web signed in as `admin@ubec.test` on **Needs assessment**, cycle "Direct Intervention 2027". Second tab: LOT 1 BATCH 6 (2026) → Overview. Third tab: LOT 1 BATCH 1 (2026) → Monitoring → Findings (the fallback). |
| 15 min before | Phone signed in as **Musa Danladi, Resident Supervisor** (Demo accounts). Pull down on Home: today's routine monitoring visit on Demo 4 is there; open it once so its form downloads, then go back. |
| 15 min before | Laptop: no sleep, no sign-in rehearsals (20 sign-ins per 15 minutes). Close other apps that notify. |

---

## Opening line (0:20)

> "Two things in fifteen minutes: that your needs assessment cycle runs on the platform with the same people doing the same steps, and then one project from execution to handover, with the site side live on the phone."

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

## B. One project, execution to handover (9:00)

**Demo 4, LOT 1 BATCH 6 (2026), as seeded:** kick-off held 50 days ago and every contract milestone before completion done, so the stage bar reads **Execution**. One site (LGEA Primary School, Ikoyi), one facility unit (block of two classrooms with office & store) at 70 % from the routine report approved a week before the demo, one work phase "Roof and finishes complete" ending 2 days after the demo, one interim payment (35 %). On the demo day: a published, confirmed **Routine monitoring visit** for Musa Danladi. These dates count from the seed day (the visit is on the day after it), so **seed the day before the demo**; if the demo moves, reseed the day before the new date.

### B1. The project in Execution (0:40) · Web

**Show:** Demo 4 → **Overview**: stage bar (kick-off and mobilisation done, **Execution** current), headline tiles, **Coming up** (today's monitoring visit), **Progress** tab: work phase 1 ending, progress by facility.

**Say:** "Kick-off held, the contractor mobilised and confirmed on site. One work phase left, ending this week. The **Resident Supervisor** has a monitoring visit today: let's do it."

### B2. Monitoring report from site (2:30) · Phone · **Resident Supervisor**

1. Home → today's visit on Demo 4 → open → **Check in** (position recorded; outside the boundary would be flagged, never refused).
2. The form: one tab per section. On each tab tap **Fill this page** (demo build only; fills plausible answers, never photos or follow-up checks), then take the photos the page asks for (point at the hint **"Photograph the works, not pupils."**).
3. On the facility tab set **% complete** to **100**.
4. On **Health & safety** set **PPE worn by all workers** to **No**: the form says this will raise a finding and asks for a photo. Take it.
5. **Review** → **Fill this page** fills the summary; overall finding **Minor issues** → **Submit**.

**Say:** "Photos come from the app's camera only, stamped with time, place and the direction the camera faced, and signed by the phone. No signal on site? The report waits on the phone and sends itself later. The supervisor marked a safety issue: watch what happens to it."

### B3. Review the report: a finding is raised (1:00) · Web · **M&E Officer**

**Show:** Demo 4 → **Monitoring** → today's visit → the **monitoring report** (answers, photos with their stamps, check-in) → **Approve**. Then the **Findings** tab: the new **Minor** finding "PPE worn by all workers". Back on **Overview**: % complete moved to 100 % for the unit.

**Say:** "The **M&E Officer** reviews it. Whoever submits a report can never approve it, and only approved reports move progress. Approving raised the finding from your form rule, and the contractor is emailed a summary of findings."

### B4. Ask for a follow-up (0:45) · Web · **M&E Officer**

**Show:** **Monitoring → New monitoring visit**: kind **Ad hoc**, today, officer **Musa Danladi** → save → **Publish**. Open it: its form carries a **Follow-up check: PPE worn by all workers. Rectified?**

**Say:** "The **M&E Officer** asks for a follow-up. Every open finding travels into the next visit's form as a follow-up check, so it cannot be forgotten. An unresolved finding escalates on its own after the set number of days."

### B5. The fix is checked on site (1:30) · Phone · **Resident Supervisor**

1. Pull down on Home → the new **Ad hoc** visit → open → **Check in**.
2. **Follow-up checks** tab: **Rectified? Yes** → photo (required for Yes). **Fill this page** on the other tabs.
3. **Review** → **Fill this page** → **Submit**.

**Say:** "The supervisor confirms the contractor fixed it, with a photo as proof. A 'No' would need a comment and keep the finding open."

### B6. Accept, finding closed, work phase verified (1:15) · Web · **M&E Officer**

1. Monitoring → the ad hoc visit → **Approve**. **Findings** tab: the finding is **Resolved**, with the follow-up visit as its evidence.
2. **Cycle → BoQ & work phases** → work phase 1 → **Verify** → **Met**, note "Works complete before the end date" (asked for because it is verified early).

**Say:** "Approved: the finding closes itself. The **M&E Officer** then verifies the work phase against its deliverables. That verification drives the schedule status you saw on the portfolio."

### B7. Start completion and handover (1:00) · Web · **Director, Physical Planning**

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
| Submit stays blocked on the phone with "outside the boundary" on a photo | The phone is outside Ikoyi and Victoria Island, so retaking the photo will not help. Switch to the fallback tab, **LOT 1 BATCH 1 (2026)**: its history holds the same story, already done: the PPE finding raised from a routine report, then rectified on the next visit's follow-up check (Monitoring → Findings, then the two reports). Say "here is the same thing on another project last month", then go on with B6 step 2 and B7 on Demo 4. |
| The visit is not on the phone | Pull down on Home; check on the web that it is **published** and assigned to Musa Danladi. |
| A photo does not upload (no signal) | The report waits in the Outbox and sends itself later: say so (it is the offline point), and use the fallback tab for B3–B5. |
| New monitoring visit has no follow-up check | The finding was not raised (report not approved, or PPE answered Yes): approve the report first, then publish the visit again (**Rebuild form**). |
| Verify asks for a note | Expected: the work phase has not ended; type the note. |
| Anything else hangs | Restart the API (`npm run dev` in `server/`); the snapshot has the starting state. |

## Words to use

Needs assessment cycle · Proposed project · Site verification · Steering Committee · Funding line · Appropriation · BEAP · Monitoring visit · Monitoring report · Finding · Follow-up check · Rectified · Work phase (never "sprint" or "milestone") · Stage of the project cycle (Execution, Completion & handover) · Certificate of Completion · Defects liability period.
