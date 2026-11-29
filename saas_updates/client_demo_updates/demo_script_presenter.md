# Presenter script: UBEC Project Monitoring Portal live demo (30 minutes)

**For:** the presenter (spoken script, what to show, likely questions).
**Date:** 27 November 2026. Checked against the demo database seeded today at 10:28 with the `ubec-demo` overlay. The demo pack was built today at 11:04, and both demo-mode flags are on.
**Click-level detail and recovery:** [demo_script.md](demo_script.md) (the team walkthrough) and [demo_accounts.md](demo_accounts.md). This file is the talk track. Use those two for exact clicks if something differs.

**Legend:** **LIVE** = do the real flow. **SHOW** = point at seeded data and talk. *Optional* = cut first if short of time.

---

## Running order

| # | Segment | Clock | Who is signed in | Mode |
| :--- | :--- | :--- | :--- | :--- |
| 0 | Opening and scope | 0:00–1:00 | Director, Physical Planning (`dpp@`) | Talk |
| 1 | Planning: the annual needs assessment cycle | 1:00–9:00 | Procurement Officer → Director, Physical Planning → Finance Officer | SHOW + 2 LIVE |
| 2 | From appropriation to a project ready for award | 9:00–11:00 | Director, Physical Planning | SHOW |
| 3 | Kick-off and mobilisation | 11:00–13:30 | Director, Physical Planning | SHOW |
| 4 | The story: a monitoring visit, phone to approval | 13:30–22:00 | Resident Supervisor (phone) → M&E Officer (`me.officer@`) | LIVE |
| 5 | When things go wrong: the programme view | 22:00–26:00 | Executive Secretary (`es@`) → Director, Physical Planning | SHOW + 1 LIVE |
| 6 | Payments | 26:00–27:30 | Finance Officer (`finance@`) | SHOW |
| 7 | Completion and closure | 27:30–29:30 | Executive Secretary | SHOW |
| 8 | Close | 29:30–30:00 | – | Talk |

**If you run long, cut in this order:**
1. the batch upload (1b);
2. the default case (3b);
3. the payments breakdown (6, second half);
4. the closure pack export (7).

Never cut segment 4: it is the story.

**Projects used:**

| Script name | Code shown on screen | Where | Why |
| :--- | :--- | :--- | :--- |
| Dawakin Tofa | `2027-DI-001` → draft after the appropriation | Kano, Direct Intervention | Funded live in segment 1 |
| Demo 1 | LOT 1 BATCH 1 (2026) | FCT, Abuja Municipal, 3 schools | On track; today's visit (story) |
| Ogun mobilising | LOT 4 BATCH 3 (2026) | Ogun, Matching Grants | Kick-off held 9 days ago; 14-day mobilisation clock |
| Sokoto | LOT 4 BATCH 2 (2026) | Sokoto, Matching Grants | Mobilisation overdue; default case with the Executive Chairman |
| Demo 2 | LOT 4 BATCH 1 (2026) | Kano, Matching Grants, 6 schools | Behind, stalled, no recent report, paid ahead of work, contractor flagged |
| Demo 3 | LOT 2 BATCH 1 (2025) | Lagos, Mushin | Defects liability period ending; ready to close |

---

## Before you start (today)

| Do | Why |
| :--- | :--- |
| **Take a `pg_dump` snapshot now**, before any rehearsal ([demo_accounts.md](demo_accounts.md), "Snapshot and restore") | The appropriation can run only once per cycle; the visit, the flag decision and the upload all change the data. Restore after every rehearsal |
| Web: sign in as `dpp@`; open **Needs assessment**, cycle **Intervention year 2027 · Direct Intervention** | Segment 1 starts here |
| Phone: **Demo accounts → Musa Danladi (Resident Supervisor)**. Pull down on Home: today shows a routine monitoring visit on LOT 1 BATCH 1. **Do not confirm or open the form yet** | Segment 4 |
| Phone: location on, high accuracy; sit near a window | Photos need a GPS fix. A weak fix indoors shows as a photo gap |
| Know your check-in result | The school boundaries are in Garki, Wuse and Asokoro. Unless you are at the school, check-in will be **flagged "outside the site boundary"**. That is a talking point, not a failure |
| Files ready in `saas_updates/demo_pack/`: the five `18 Batch …` files and `16 Appropriated schedule 2027.xlsx` | Segment 1 |
| Password for every login: `Password123!`. Change person with user menu → **Switch user** | |

---

## 0. Opening and scope (0:00–1:00)

**Say**

> Good afternoon. Today I'll walk you through the UBEC Project Monitoring Portal, which we have built to unify the planning, execution and delivery of UBEC and SUBEB projects, for both Direct Intervention and Matching Grants.
>
> The platform already covers much more than we can show in thirty minutes: the security and audit controls, the validation rules, and the settings UBEC and the SUBEBs will need for real-world use. Today I'll stay on the core project lifecycle as your Project Cycle Manual describes it:
> - needs assessment, validation, costing, prioritisation, approval and inclusion in the budget;
> - then procurement;
> - then execution: kick-off, mobilisation, routine monitoring and the review of monitoring reports, following up corrective action, and recording payments;
> - and finally completion, handover and closure.
>
> I'll show it the way your people would use it: each step from the seat of the person who owns it.

**Show:** nothing yet. The Needs assessment page is already open.

---

## 1. Planning: the annual needs assessment cycle (1:00–9:00)

### 1a. The cycle (SHOW, 2 min)

**Signed in:** Director, Physical Planning (`dpp@ubec.test`, Ifeoma Nwosu).

**Say**

> Before a project can be executed, its need goes through a series of stages. The platform runs all of them in the **Needs assessment** section, as one annual cycle per programme: a national cycle owned by UBEC for Direct Intervention, and one cycle per State, owned by the SUBEB, for Matching Grants.
>
> Every proposed project in the cycle comes in as a needs assessment on UBEC's Excel template. It holds:
> - the schools and their locations;
> - a breakdown of the facilities needed at each school;
> - the Bill of Quantities priced at UBEC's standard rates;
> - the justification and assumptions;
> - and later, the drawings.
>
> One proposed project can cover several schools.
>
> Where does a need come from? Your manual lists the sources: requests from communities, States and the Presidency; field visits and monitoring reports; and last year's proposals that were not funded. When this cycle opened, last year's unfunded proposals were offered for carry-forward. They come back in at Validation so the need is confirmed again.

**Show**

| Action | Point at |
| :--- | :--- |
| The facts row and the **deadline strip** | The manual's calendar: identification by 30 May, validation 31 July, design 30 September, costing, prioritisation, approval by 31 October. Each step shows its state against today |
| **Proposed projects** tab (switch "Waiting for me" off) | One row per proposed project, with its stage, status and flags. The cycle has a project at every stage |
| `2027-DI-006` (Argungu, Kebbi) | **Essential facilities** flag: no water at the school (manual p.7: toilets, water and solar at every school) |
| `2027-DI-007` | **Possible duplicate** of 006: same school |
| `2027-DI-010` (Girei) | **Rate variance**: desks priced above UBEC's costing standard |
| `2027-DI-013` (Ajaokuta storm damage) | **Out of cycle**: an emergency, with its authorising document, waiting for the Executive Secretary |

### 1b. Proposed projects arrive (LIVE, 1.5 min, *optional*)

**Switch user → Procurement Officer** (`procurement@ubec.test`, Zainab Abdullahi).

**Say**

> Proposed projects are uploaded by Procurement: UBEC's for Direct Intervention, the SUBEB's for Matching Grants. Who uploads is a permission, so UBEC can give it to Physical Planning instead if it prefers. Several files can go in at once.

**Show:** **Upload needs assessments** → select the five `18 Batch …` files → **Check 5 files**.
- Four files are valid. **Batch 4** is refused, with sheet, row, column and reason for each error.
- **Save 4 valid files**: four new references at Identification.

> Nothing is retyped. Sites, facilities and costs are read from the file. A file with errors is refused with exactly what to fix, and the good files go in.

**Switch user → Director, Physical Planning.**

### 1c. Validation, costing, prioritisation, approval (SHOW, 3 min)

**Say: fill in the stages as you click (the blanks in your draft)**

| Stage | Who does it on the platform | Show |
| :--- | :--- | :--- |
| **Validation** | **M&E Department** for Direct Intervention; **SUBEB Physical Planning** for Matching Grants (manual p.15, p.40). Desk review plus a site verification, which the officer can do on the phone: GPS at the school, photos, and a count of what already exists. The uploader can never validate their own proposal | Open `2027-DI-006` → **Validation** tab: the field verification assigned to Ngozi Eze (M&E Officer), due 30 Nov |
| **Costing** | **Quantity surveyors in Physical Planning** (SUBEB Physical Planning for Matching Grants), against UBEC's **costing standard**: a versioned rate library with ceilings and the supervision and monitoring line the manual requires (p.8). The validator cannot also cost | Back to the list: `2027-DI-010` at Costing with its variance. *Optional:* **Standards** in the sidebar |
| **Prioritisation** | The **Steering Committee**: chaired by the Executive Secretary for Direct Intervention, the SUBEB steering committee for Matching Grants. Scored on the manual's framework, **Impact 60 % / Ease of Implementation 40 %** | **Prioritisation** tab: the finalised ranking, the **funding line** at the ceiling, `2027-DI-005` below it. On `2027-DI-003`, the **divergence** mark: two members scored a criterion 2 points apart |
| **Approval** | Direct Intervention: **management review, then the Executive Secretary**, by 31 October. Matching Grants: **SUBEB management, then the Executive Chairman** endorses by 30 October, then the SUBEB submits its **BEAP to UBEC**, and UBEC Executive Management approves by 30 November | **Approvals** tab: the Prioritised Project Portfolio approved, memo attached; `2027-DI-004` excluded with a reason ("Not funded, carried forward") |

**Say**

> By the end, each approved proposed project is complete: description, schools and locations, justification, drawings, Bill of Quantities, assumptions, cost estimate and validation evidence. The Validated Project List, the Cost Estimate Report and the Prioritised Project Portfolio are generated by the platform from these records, not compiled by hand.
>
> Committee members score independently. Nobody sees another member's scores until the chair finalises. Members declare conflicts, and are recused from proposals they uploaded, validated or costed.

### 1d. The appropriation (LIVE, 1.5 min)

**Switch user → Finance Officer** (`finance@ubec.test`).

**Say**

> Your manual is clear that procurement planning starts only once the budget is appropriated (p.9). So in the platform, a proposed project becomes a project at that moment and not before. For Matching Grants, the same moment is UBEC's approval of the State's BEAP.

**Show:** cycle Direct Intervention 2027 → **Funding** tab → **Import appropriated schedule** → `16 Appropriated schedule 2027.xlsx`.
- Preview: `001` and `002` funded in full, `003` **partly funded at 90 %**.
- Enter the appropriation date → **Confirm**.
- Result: **three draft projects**, origin "Needs pipeline".

> Three draft projects now exist. Each carries its schools, facilities and Bill of Quantities from the needs assessment, and the partly funded one carries the amount appropriated. The proposals that were not funded are kept and offered again next year. And no project can go live without a traceable origin like this one.

### Questions likely in segment 1

| Question | Answer |
| :--- | :--- |
| Can the States run their own needs assessment on this? | Yes. Each State has its own Matching Grants cycle, owned by its SUBEB. A SUBEB sees only its own State. UBEC steps in at the BEAP review and approval |
| What if a SUBEB doesn't have enough staff to keep validator, coster and approver separate? | The blocked person asks for an override with a reason, and a *different* authorised person approves it. The override is flagged on the proposal and in the audit ledger |
| Can we change the 60/40 weighting or the criteria? | Yes. The rubric is a setting per programme. It is frozen when a cycle opens, so a cycle in progress is never scored on changed rules |
| What about emergencies and presidential directives? | The out-of-cycle route, as with Ajaokuta. It needs a reason and an authorising document, and is approved by the ES (or the Executive Chairman, then UBEC, for Matching Grants). It is labelled "Outside annual cycle" on every list and export |
| Do States have to use your template? | They use UBEC's template, with dropdowns from UBEC's own facility list. When the template changes, we update the template; nothing has to be rebuilt |
| Our rates change with inflation. | Quantity surveyors publish a new version of the costing standard. Versions already used by a cycle or a costed proposal are locked, so past estimates stay explainable |
| Does a monitor's finding automatically become a new need? | Not automatically today. Monitoring reports are a source the manual lists, and they feed the needs assessment file that is uploaded. Linking findings straight into the next cycle is a natural next step |
| Does it connect to the Ministry's budget systems? | Not directly today. The budget submission is recorded with its acknowledgement, and the appropriation comes in as a checked Excel import. An integration can replace the import later |
| What if the appropriation differs from what we approved? | Partly funded projects are created at the appropriated amount. Rows that match no approved proposal are refused unless they are an approved out-of-cycle project |

---

## 2. From appropriation to a project ready for award (9:00–11:00, SHOW)

**Switch user → Director, Physical Planning.** Open the Dawakin Tofa draft (Needs assessment → `2027-DI-001` → its project link, or Portfolio → search "Dawakin Tofa").

**Say**

> Procurement then packages funded projects into lots and batches on the procurement plan. That's where the codes your teams use come from, such as LOT 2 BATCH 1. The bidding itself follows the Public Procurement Act outside the platform: advertising, bid opening, evaluation, BPP no-objection and Tender Board. What comes back into the platform is the result: the contractor, the award and signing dates, the contract sum and the award documents.

**Show**

| Action | Point at |
| :--- | :--- |
| **Overview → Origin** card | Reference `2027-DI-001`: approved and funded amounts, rank, needs assessment versions. The history is one click away |
| **Project settings → Project → Sites** | Three schools already present from the needs assessment. *Optional:* **Find address** on one |
| **Contract → Contractor** | The picker shows each contractor's **star rating** from monitoring data. A new contractor stays inactive until a signed contract is on file. Suspended contractors cannot be chosen |
| **Contract** dates | Award and signing dates: the mobilisation clock starts from these |
| **Team & monitoring** | Where the **M&E Officer and Resident Supervisor** are assigned and the visit plan is previewed. A workload warning appears beyond the manual's 7–10 sites per supervisor |

**Say**

> When setup is complete, the project is activated, and the contract milestones and monitoring visits are scheduled automatically from the programme's rules.

### Questions likely in segment 2

| Question | Answer |
| :--- | :--- |
| Why isn't procurement in the platform? | It runs under the Procurement Act on BPP's processes and portal. We record its outputs, so the project file is complete without duplicating that process. It can be added later if UBEC wants it |
| What about ongoing projects that never went through this? | They can be imported in bulk from the project register in Excel, with their % complete, and are marked "Imported from the register". Older projects are kept as legacy records |
| Who assigns the codes? | The platform, in order within each lot and year. Nobody types codes |

---

## 3. Kick-off and mobilisation (11:00–13:30, SHOW)

**Still Director, Physical Planning.**

### 3a. Kick-off and the mobilisation clock (1.5 min)

Open **LOT 4 BATCH 3 (2026)** (Ogun, Matching Grants) → **Cycle → Kick-off & mobilisation**.

**Say**

> After the award, the kick-off meeting is held as normal, and the platform tracks what your manual requires of it:
> - every stakeholder group invited: contractor, UBEC State office, SUBEB, beneficiary;
> - notice at least a week ahead;
> - a quorum of one representative per group;
> - minutes signed and uploaded;
> - for Matching Grants, the programme of works at or before the meeting.
>
> Then the clock starts. Direct Intervention contractors must mobilise within 21 days of award; Matching Grants within 14 days of the kick-off.

**Show**
- **Kick-off** tab: invitees by group, quorum, signed minutes.
- **Contract milestones** tab: each due date calculated, with status (done, due, overdue).
- **Mobilisation** tab: the contractor-on-site deadline and the mobilisation check visits proposed every two weeks (manual p.28).

> The contractor is confirmed on site by the officer's monitoring visit, not by the contractor saying so.

### 3b. When a contractor fails to mobilise (1 min, *optional*)

Open **LOT 4 BATCH 2 (2026)** (Sokoto) → **Kick-off & mobilisation**, then the **default case**.

> Here the contractor did not mobilise in time. The platform opened a default case on its own, and it follows your chain: Director Legal review, then the decision. That's the SUBEB Executive Chairman for Matching Grants, the Executive Secretary for Direct Intervention. A termination is recorded and the history stays.

### Questions likely in segment 3

| Question | Answer |
| :--- | :--- |
| Do contractors log in? | No, by design for now. Contractors are records in a register with contacts, and they receive emails: the kick-off notice and the summary of findings after each approved monitoring report. A contractor portal can be added later |
| Your manual says 3 weeks after kick-off in one place and 3 weeks from award in another. | We noticed. We use 21 days from award for Direct Intervention (p.12) and warn if the kick-off is planned too late in that window. It is one setting if UBEC decides otherwise |
| Can the deadlines be changed? | Yes. They are rules on each programme. A project keeps the rules it started with |

---

## 4. The story: a monitoring visit, phone to approval (13:30–22:00, LIVE)

### 4a. The story (1 min)

**Show:** web, still Director, Physical Planning: **Demo 1** (LOT 1 BATCH 1, 2026) → **Overview**.

**Say**

> Let me make this concrete. This project builds a two-classroom block with an office and store, a toilet block with a borehole, and supplies furniture across three schools in the FCT.
>
> Picture a four-year-old at the **Model ECCDE Centre in Asokoro**, one of the three schools. She arrives early, eager to learn. Her centre was promised sixty sets of child-size tables and chairs for two classrooms. Suppose the supplier delivers forty. The first classroom is furnished; hers is not, and her class sits on mats.
>
> In the past, the delivery might be marked complete, and nobody would report that one classroom was missed. The portal is built so that oversights like this are reported, followed up and closed, so that she can focus on what she came to school for.
>
> Today is a scheduled monitoring visit. Let's follow the Resident Supervisor.

*If you want the "rural" framing:* say "a school like this one in rural Kano or Sokoto" for the picture, then "today's live example is in the FCT".

### 4b. On site, on the phone (4 min)

**Phone (mirrored):** Musa Danladi, Resident Supervisor.

| Step | Do | Say |
| :--- | :--- | :--- |
| 1 | Home: the calendar and **today's routine monitoring visit** on LOT 1 BATCH 1 | "His week is planned for him: the visits come from the monitoring plan, and the manager publishes them." |
| 2 | Open it → **Confirm** → **Check in** | "Check-in records where he is. We're not at the school, so it's **flagged outside the site boundary**. It is not refused, but the reviewer will see it." |
| 3 | Form, **Progress**: "Works are on programme" **4**; estimated completion **80**; take **2 photos** | "The form was assembled for this visit: fixed sections from your manual's checklist (progress, workmanship, materials, health and safety, environment), plus one block for each facility being built in this work phase." |
| 4 | **Classroom**: stage reached, % complete **90**, workmanship **Yes**, 1 photo | |
| 5 | **Toilet**: stage, % **50**, workmanship **Yes**, 1 photo, plumbing connected **No** (avoids an extra photo) | |
| 6 | **Pupils' furniture**: quantity delivered **40** (of 60). "Items match the specification" **No** → comment: *"Only 40 of 60 sets delivered; classroom B has none."* 1 photo (photograph the chairs in the room) | "This is the moment. He counts what is actually there." |
| 7 | Workmanship **4**; materials **Yes**, certificates **Yes**; PPE **Yes**, fenced **Yes**, incidents **No**; waste **Yes**, erosion **Yes** | Point at the camera hint "Photograph the works, not pupils." |
| 8 | **Review → Submit** | "Every photo carries GPS, time and the direction the camera faced, taken in the app and signed by the phone. With no signal, the report waits in the outbox and sends itself later." |

### 4c. Review and what happens next (3 min)

**Web: Switch user → M&E Officer** (`me.officer@ubec.test`, Ngozi Eze).

| Step | Do | Say |
| :--- | :--- | :--- |
| 1 | Demo 1 → **Monitoring** → today's visit | "The monitoring report, with every answer and photo: where and when each was taken, the direction faced, and the check-in flag." |
| 2 | **Approve** | "The person who submits a report can never approve it, and only approved reports move progress." |
| 3 | **Monitoring → Findings** tab | "The 'No' raised a **finding** automatically. Nobody had to remember to report it. The contractor is emailed a summary of findings, and the finding goes onto the next visit's form as a follow-up check." |
| 4 | In the same tab, the resolved **PPE** finding from earlier on this project | "This is how it closes: a PPE finding raised on one visit, checked on the next, marked rectified." |
| 5 | **Cycle → BoQ & work phases** | "Progress follows what was verified: the furniture shows about two-thirds delivered, not 100 %, and the project's total moves with it." |
| 6 | *Optional:* **Monitoring → Calendar** | "Every visit on one calendar: who, where, which status." |

**Say**

> That's the loop your manual describes: scheduled supervision, a report uploaded within the week, non-compliance flagged for corrective action, and checked on the next visit. When the remaining twenty sets arrive, the next visit's follow-up check is answered "Yes" and the finding closes, with the photos to prove it.

### Questions likely in segment 4

| Question | Answer |
| :--- | :--- |
| What if there's no network at the school? | The app works offline. It holds the visits from 30 days back to 14 days ahead and every visit's form. Reports, photos and voice notes queue on the phone and send when there is signal, with no duplicates |
| Can an officer fake a visit or reuse photos? | Photos are taken in the app's camera, not picked from the gallery. Each carries GPS, accuracy and heading, a fingerprint and the phone's signature. Simulated locations are flagged. Check-in away from the site is flagged. A photo can only be used by the officer who took it, on that project |
| Can we change the questions? | Yes, in **Forms & facilities**: fixed sections and a sub-form per facility, versioned. Changes apply to future visits. A report always keeps the exact form it was answered on |
| Could a short delivery raise a finding by itself, without the officer saying "No"? | Each question carries rules: require a comment, require a photo, raise a finding at a set severity. We can add a shortfall rule for quantities |
| Who reviews reports? Can independent monitors take part? | The review step is configurable; the default is M&E review. Independent COREN-certified firms use the same app inside their own organisation, for independent visits |
| How many sites per supervisor? | The workload view warns above the manual's 7–10 sites, based on scheduled visits and assigned projects |
| What phones does it need? | A standard Android phone or iPhone with a camera and GPS. Photos are compressed to keep uploads small |
| Are voice notes transcribed? | Yes, by a speech-to-text service. It can run on a server UBEC controls, or be switched off. There is no other AI: every check is a fixed, explainable rule |
| Your manual says contractors submit progress updates (p.30). | Today progress comes from UBEC's and the SUBEBs' own officers, which is stronger evidence. Contractor documents can be filed by staff, and a contractor upload channel can be added |

---

## 5. When things go wrong: the programme view (22:00–26:00)

### 5a. The portfolio (SHOW, 1.5 min)

**Switch user → Executive Secretary** (`es@ubec.test`).

**Say**

> Not every project behaves like that one. Your manual asks for an online dashboard with real-time visibility of progress, compliance, risks and use of resources (p.13). This is the Executive Secretary's view.

**Show**
- **Portfolio**: the four figures, the **map** with one pin per school across six zones, and the register with LOT/BATCH codes and the intervention year.
- Filter **Zone** North West → **State** Kano. Expand **Demo 2**'s row: six schools, two **Behind**.
- Open **Demo 2 → Overview**: the alert chips.

> The platform raises these itself, even when nobody reports anything:
> - **Delayed**: a work phase has ended with work unfinished.
> - **Stalled**: no verified progress for 30 days.
> - **Monitoring overdue**: no approved monitoring report for 14 days.
> - **Paid ahead of work done**: payments run more than 15 points ahead of verified progress.
>
> Also on this project: the contractor is **flagged**, and the budget is 17 % above the approved BEAP.
>
> Back to our story: if the Resident Supervisor had simply stopped visiting, the silence itself would have raised an alert.

### 5b. The contractor flag (LIVE, 2.5 min)

**Switch user → Director, Physical Planning.** Go to **Contractors** → filter **Flagged** → **Sahel Build & Civil Works Ltd**.

**Show**
- Rating breakdown: workmanship, work phases met, findings, mobilisation.
- The **flag**: five monitoring reports in 60 days rating workmanship 3 or below, each listed as evidence.
- **Decide → Payment hold**, with a short reason. Point at the other options: additional visits, formal warning, and the heavier actions (deduction, stop work, replacement, suspension), which go to Legal review.

> The rating is computed from monitoring reports; nobody types it in. The rule raises the flag, a person decides, and the decision is recorded. The Executive Secretary can see the flag but not decide it: that sits with Physical Planning.

### Questions likely in segment 5

| Question | Answer |
| :--- | :--- |
| Who gets told about these alerts? | The people who act: the schedule followers, visit planners, Finance for spending, and the escalation holders. Stalled sites and overdue updates also reach the field officers' phones |
| Can we set the thresholds? | Yes. 30 days, 14 days and 15 points are defaults per programme |
| Can a SUBEB see this for its own State? | Yes, for its own projects only. UBEC HQ sees the whole programme |
| Can we report this to the Minister? | The Programme KPIs page tracks 21 KPIs taken from your manual's KPI columns, with monthly trends. The register, payments, visits, findings and KPIs all export to Excel, and the register also to PDF |
| Is the contractor rating fair to new contractors? | Below a minimum number of reports a contractor shows "Not yet rated". Older reports count for less over time |

---

## 6. Payments (26:00–27:30, SHOW)

**Switch user → Finance Officer.**

**Say**

> Contractors are paid through your finance system, not through the portal. The portal records each payment against the contract, holds retention at the project rate, and flags what should not happen.

**Show**
- **Demo 2 → Payments**: the **payment hold** banner from the decision a moment ago. Open **Record payment**: an interim payment now needs an override reason and would be flagged "Paid during hold". **Cancel.**
- *If time allows:* **Portfolio → Payments → Breakdown → Zone → North West → Kano**: totals by State and LGA. Export to Excel.

> Exceptions are flagged automatically: a final payment before the Certificate of Completion, a payment above the contract sum, a payment during a hold. A wrong entry is voided with a reason, never deleted.

### Questions likely in segment 6

| Question | Answer |
| :--- | :--- |
| Can it pay contractors or connect to GIFMIS? | It records payments. Payments are entered by Finance today, and the record is ready to take a feed from a finance system later. We would scope that integration with UBEC |
| What about valuations? | The basis is verified progress. "Paid against % complete" sits beside every project, and spending ahead of progress raises an alert |

---

## 7. Completion and closure (27:30–29:30, SHOW)

**Switch user → Executive Secretary.** Open **Demo 3** (LOT 2 BATCH 1, 2025, Lagos) → **Overview**, then **Cycle → Completion & handover**.

**Say**

> At the end, your manual is strict: no handover, final payment or closure without a signed Certificate of Completion.

**Show**

| Tab | Point at |
| :--- | :--- |
| **Certificate** | The CoC could only be drafted after an accepted final evaluation visit. Signature slots per department head. The beneficiary's signature is recorded from the signed paper copy. Issued as a PDF |
| **Handover** | The handover response recorded by one officer and reviewed by another; the handover certificate issued |
| **Project closure** | The checklist, automatic and manual items. **Audit sign-off can never be waived.** The project cannot close before the defects liability period ends |
| **Project closure file** (*optional* export) | One ZIP: documents, certificates, monitoring visit summaries, and the full audit trail with its integrity check |

> Every action you've seen today was written to a tamper-evident audit ledger as it happened. The closure file hands your auditors the whole history in one download, and they can verify nothing was altered.

### Questions likely in segment 7

| Question | Answer |
| :--- | :--- |
| Can a project close with open defects? | Defects are tracked during the liability period and closed by an officer with site photos. The checklist and the end of the liability period gate the closure |
| Matching Grants have extra closure steps. | Post-closure evaluation, archiving and audit (manual p.54) are built in for Matching Grants. The evaluation is scheduled from the close date |
| Lessons learned? | Captured in the closeout report and shared internally. Contractor ratings at closure feed the contractor register |

---

## 8. Close (29:30–30:00)

**Say**

> To sum up: one platform from the first identified need to an audited closure file. Your manual's rules are enforced at the moment each step is taken. The evidence comes from site, and it can be trusted. And the dashboard is built from the work itself, not from reports compiled afterwards. Thank you. We're happy to go deeper on any part.

---

## General questions (any time)

| Question | Answer |
| :--- | :--- |
| Where is the data hosted? | It is a deployment choice. The platform uses a PostgreSQL database and standard object storage, so it can run in a Nigerian data centre or a cloud of UBEC's choosing. We'll agree that with UBEC ICT |
| Is it secure? | Every action checks the person's role. Each SUBEB sees only its State. Accounts lock after repeated failed sign-ins. Files are reached only through short-lived links. Separation of duties is enforced by the server, and every change goes to a hash-chained audit ledger |
| Can we change things ourselves as the manual is revised? | Most rules are settings per programme: stages and deadlines, scoring, approval chains, milestones, visit plans, forms, alert thresholds, closure rules, KPI targets. Running cycles and projects keep the rules they started with |
| Can we get our data out? | Yes. Every main screen exports to Excel, and the closure file packages a whole project |
| Is there AI making decisions? | No, at UBEC's requirement. Every check is a fixed rule you can read. Speech-to-text for voice notes is the only model |
| Has it been tested in the field? | It is fully built and covered by automated tests. Field trials with officers are the next step, ideally a pilot in a few States |
| How long would a rollout take, and what does it cost? | Do not commit on the spot: "We'd propose a pilot with a few States and the next needs assessment cycle, and come back with a plan and commercials." |

---

## Your draft: what changed and why

| Your text | Changed to | Why |
| :--- | :--- | :--- |
| "UBEC Project Monitoring Protal that we have build" | "…Portal, which we have built…" | Typos |
| "This entire process is captured in the platform in the ___ section" | "…in the **Needs assessment** section" | Sidebar name |
| Needs repository: needs are "consolidated into project candidates by ___" | Each uploaded needs assessment **is** a proposed project (it can cover several schools). The cycle's list of proposed projects is the repository | The platform has no separate pool of single needs that someone merges. Saying so would invite a request to see it |
| "Carried over from previously created projects that have not yet been executed" | "Last year's proposals that were not funded are offered for carry-forward" | Carry-forward works on unfunded proposals, not on projects |
| "Unaddressed needs as reported by monitors" | Listed as a source per the manual; not an automatic link | No automatic feed from findings into the cycle exists today |
| Validation by ___ / costing by ___ / prioritisation by ___ / budget approval by ___ | M&E (DI) or SUBEB Physical Planning (MG) / quantity surveyors in Physical Planning / the Steering Committee (chaired by the ES; the SUBEB committee for MG) / management review then the ES (DI), or Executive Chairman then the BEAP approved by UBEC (MG) | Matches the platform's default chains and the manual |
| "Once the budget is approved, procurement planning … may commence" | The proposed project becomes a project at the appropriation (DI) or the BEAP approval (MG). Procurement is outside; its result is recorded | That is exactly what the platform does |
| "Inspector check-in, contractor arrival, work reporting" | Officer check-in; mobilisation confirmed by the officer's visit; **officers** report, not contractors | Contractors have no login |
| "Payments to contractors" | "Records payments made in your finance system" | The platform does not pay |
| Classroom story (chalkboards and desks, rural State) | Child-size tables and chairs at the Model ECCDE Centre, Asokoro (Demo 1): 40 of 60 sets delivered | Today's live form asks for the quantity of pupils' furniture against 60 planned, and a "No" raises a finding. Chalkboards are not in the demo scope |

---

## If something goes wrong (segment-specific; full table in [demo_script.md](demo_script.md))

| Problem | Recovery |
| :--- | :--- |
| Photos show as gaps / submit blocked on photos | GPS fix too weak indoors: move to a window, wait a few seconds, retake |
| Today's visit missing on the phone | Pull down on Home. If still missing, check on the web (M&E Officer → Demo 1 → Monitoring) that the 27 Nov visit is Planned |
| No new finding after approval | Check the furniture "Items match the specification" was **No**. If you answered Yes, say it and show the resolved PPE finding instead |
| Furniture progress not moved | Refresh **BoQ & work phases**. If still unchanged, show the report's answers and move on |
| Appropriation refused "already imported" | Rehearsal residue: restore the snapshot. During the demo, say "this cycle is already appropriated" and open one of the drafts |
| A screen hangs | Restart the API (`npm run dev` in `server/`). Keep the laptop awake |
