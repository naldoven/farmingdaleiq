# FarmingdaleIQ — Architecture & Product Plan

A single-store restaurant operations web app for the Farmingdale store, modeled on the
workflows of Ecolab KitchenIQ™ (formerly VSBL). This is an independent implementation:
we replicate the *workflows and features* our team already knows, with our own code,
design, and branding. Two apps already running at the Avondale store, the Talent Hub
and the Catering Hub, contribute two more pieces: the trainee lifecycle folded into
Training, and the Catering module (see Reference sources).

## Locked decisions

| Decision | Choice |
|---|---|
| Platform | Web app only (mobile-first, installable as a PWA). No native mobile app. |
| Stack | Next.js (App Router) + Supabase (Postgres, Auth, Realtime, Storage), deployed on Vercel |
| Login | Personal accounts only (email/password via Supabase Auth). No shared-tablet PIN kiosk mode. |
| Hardware | None. No Bluetooth thermometer (never planned), no equipment sensors. Temps are typed in manually. |
| Employee data | Entered manually in-app (no payroll sync). |
| Scope | All modules built in one project: People/Teams, Checklists, Tasks, Setups & Shifts, Waste, Infractions/Accountability, Tokens & Rewards, Team Feed, Training, Vendors, Maintenance, Catering, Reporting, Notifications. Chat is explicitly excluded. |
| Vendors module | Directory + contacts only (no ordering/inventory sync). |
| Maintenance | Full module modeled on UpKeep: requests → leader approval → work orders assigned in-house or to a vendor; equipment registry with repair history; time-based preventive maintenance auto-generating work orders; cost + invoice tracking. No parts inventory, no meters/IoT. |
| Position ratings | Adopted from OneClick: star ratings per person per position (quick-rate + full rubric), 30-day re-rate prompts, color-coded views, and rating-driven auto-placement suggestions when building setups. |
| Training model | Adopted from OneClick: Development Passports (position passports + leadership passports with leader stamping, 3-star gate) replace the plain courses/plans model. Vendor-linked courses survive as passport items. |
| Breaks | Adopted from OneClick: full compliance engine — rule-based eligibility (hours, minor status, time of day; NY rules preloaded), auto-sequencing by arrival, authorized-vs-actual tracking, overdue alerts, compliance reports. |
| UI touches | Adopted from OneClick: highlight status badges (New/Minor/Trainee/Leader/Birthday/Needs Break), a visual drag-and-drop store layout for the setup board, and monthly + persistent checklist repeat modes with non-completion alerts. |
| Notifications | In-app notification center + Web Push (PWA) + Discord. |
| Discord | Team chat lives in Discord (we build no chat). The app posts to Discord via channel webhooks with per-user @mentions (Discord IDs stored on profiles). Tasks and other items carry a "Notify Discord" flag; overdue/incomplete alerts, maintenance events, wins & announcements, and reward claims auto-post to configurable channels. No bot/DMs in v1; the event routing is designed so a bot can be added later. Personal/sensitive events (infractions, disciplinary actions) never post to Discord except optionally to a private leaders-only channel. |
| Tokens | Full economy replica: auto-earn on task/checklist completion, Top Performer awards, Recognitions, peer-to-peer gifting, rewards store with fulfillment tasks. |
| Locations | Single store. A `stores` table exists so multi-location could be added later without a rewrite, but all UI assumes one store. |
| Catering | Full module modeled on our Avondale Catering Hub: a stage pipeline (New → Confirmation call → FOH Setup → Pickup/Delivery → Follow-up → Closed) with per-stage checklists, order records built from a menu catalog, FOH setup lists that auto-scale from headcount and items, a guest-contacts CRM with follow-up calls, and catering analytics. Catering orders are their own records, separate from the daily-ops Setups module. |
| Talent lifecycle | Adopted from our Avondale Talent Hub and folded INTO the passport model, not built as a second system. The station-scoring grid and trainee weekly schedule are views over passport data; graduation + the 30-day audit (PASS locks, PIP returns to development) are passport lifecycle stages; the Masters and Leadership stage pipelines are leadership passports expressed as stage tracks; the editable org chart reads filled/vacant slots from roles + pipeline promotions. |
| Store config | Seeded from the live Farmingdale KitchenIQ (dayparts, roles, infraction types + points, disciplinary ladder, rewards, break rule, food holding ranges). Real values captured in "Store configuration (Farmingdale)" below; they replace the placeholder examples in the open questions. |
| Not adopted from Avondale | The Talent Hub hiring board (hours forecast, green/yellow/red staffing zones) and the access-code page gate (personal logins already handle auth). |
| Scheduling | KitchenIQ pulls the working roster from an external scheduling provider (mapped to store areas) rather than scheduling in-app. FarmingdaleIQ builds its own Setups but assumes employee availability is entered/managed elsewhere; no scheduling-provider sync in v1. |

## How the reference app works (research summary)

Compiled from the vendor's public support documentation and product pages. Each module
below describes observed behavior we intend to reproduce.

### Identity, roles & permissions
- Every employee has a profile. What a user can see/do is governed by granular
  permissions (e.g. "Manage Checklist Templates", "Manage Shifts", "View Shifts",
  "Checklist Reporting"), grouped into roles.
- An employee's profile aggregates their personal record: assigned to-dos and
  completion history, accountability record (infractions + disciplinary actions),
  training progress, and token balance.

### Home screen
- Shows "my day": any Setup positions the user is assigned to today, their to-dos,
  and their current token balance. Tapping a position opens the posted Setup.

### Checklists
- Built from **templates**: a template contains ordered **sections**, each with ordered
  **questions**.
- Question types include yes/no-style checks, numeric entries, free text, and
  **temperature questions**. A temperature question is attached to a **Food Item**
  which carries its acceptable temperature range. An out-of-range reading forces a
  **corrective action** before the checklist can proceed. Questions can optionally
  allow an **N/A** response.
- Follow-up actions can be raised from problem answers (the vendor is extending this
  to all question types in 2026 — we build it for all types from day one).
- **Scheduling**: checklists recur daily or weekly, can be restricted to specific days
  of the week (e.g. clean lemonade machines Tue/Thu/Sat), and belong to a shift
  (day-part). Due time defaults to end of shift but is customizable; an optional
  start time prevents early completion.
- **Assignment**: a checklist can be linked to a position (auto-assigned when a Setup
  posts), assigned to a team, or left unassigned for manual delegation during a shift.
- Completion feeds reporting (completion rates, flagged answers, temp failures).

### Tasks (To-Dos)
- One-off or recurring tasks, assigned to a person or a position, with start/due
  times inside a shift. Assignment triggers a notification.
- Un-assigned to-dos for a shift sit in a pool visible to the shift leader for manual
  delegation.
- The system itself creates tasks (e.g. a reward claim generates a fulfillment task
  for leaders; a flagged checklist answer generates a follow-up; a maintenance work
  order assigned to a team member generates a "maintenance" task, reappearing each
  day it's still open — leader decision 2026-08-05, one-way link: completing it
  never changes the work order, see app/(app)/tasks/maintenance-sync.ts).
- Completion can award tokens.

### Setups & Shifts
- A **shift (day-part)** is a block of the operating day (e.g. breakfast/lunch/dinner)
  owned by a shift leader.
- **Setup templates** define which position **groups** and **positions** are needed
  for a given day-part.
- A leader creates a **Setup** for a date + shift from a template, assigns employees
  to positions, and posts it. Posting puts each person's position on their home
  screen and auto-assigns the checklists/tasks linked to those positions.
- Shift leader tooling: **Lead Duties** checklist for the shift, break management,
  **Shift Notes** to the team, roster view (full-day or hourly), and a prompt at
  shift end to pick a **Top Performer** (who gets tokens + a public feed shoutout).

### Cleaning (added 2026-10-25, full spec in docs/CLEANING-PLAN.md)
- One **master list** of every deep clean in the building, each item tagged with an
  area **zone** (BOH: Boards, Prep, Breading, Machines, Dish to door, Dumpster; FOH:
  Front counter, Vestibule, DT cockpit, Dining room, Patio, Restrooms, Playground) and
  a reference photo with an optional drawing that marks the exact spot. Each area keeps
  the color of its group on the store's zones message (Green, Yellow, Blue, Red,
  Purple, Orange), so printouts stay color-coded.
- **Constants** run on fixed weekdays (Mon to Sat, the store is closed Sunday) in the
  AM or PM half. **Variables** repeat every 1, 2, 3, 4, 6, 8 or 13 weeks, in AM, PM or
  either half. "If needed" items can be marked checked but not needed.
- **Walkthrough** (built first): leaders photograph items with a live in-app camera,
  pick the zone in the camera's top bar, fill in name and cadence on the spot, and
  each save lands as a draft that a planner approves. Photos queue on the phone and
  upload in the background with retries; the server dedupes by the phone's photo id.
- **Front and back of house** (2026-12-02): every cleaning screen is split by side. The
  side is in the path (`/cleaning/boh/...`, `/cleaning/foh/...`) and is only a view
  filter: a clean's side is its area's side (`cleaning_zones.side`), through item and
  assignment, and a write never takes a side from the browser. A row whose area cannot
  be resolved counts as back of house, so it shows on exactly one side. Each side has its
  own Today, Week board, Found and fixed, Master list, Walkthrough, Stats and settings,
  its own slot-cap grid, its own coordinators and its own alerts. Old `/cleaning/...`
  URLs redirect to back of house (`next.config.ts`).
- **Planning rights**: the `cleaning.plan` key (Location Manager, Director) plans both
  sides; a per-person coordinator tag is per side (one `(user, side)` row), so a
  coordinator keeps her leader role and plans only the side she is tagged for. Every
  planner action reads the side of the row it touches from the database and checks
  `can_plan_cleaning_side`; row-level security enforces the same rule. `can_plan_cleaning`
  still means "plans at least one side" and decides who may open the module.
- **Weekly board** (Phase 1): an hourly job builds next week from Thursday 8pm
  (constants on their days, due variables most overdue first into open AM/PM slots up
  to each half-day's cap, the rest in a "due, not placed" tray). Planners move, skip
  with a reason, remove, or pull in items through Saturday; the week is live Monday.
  One week row and one build serve the store, but each side is planned on its own: that
  side's items against that side's caps and that side's cleans already on the board, so a
  front of house clean never takes a back of house slot. "Build now" builds both sides
  with the service-role client once the planner check passes, because a one-side
  coordinator would otherwise be refused on the other side's rows.
- **Today**: leaders see the day's AM and PM cleans and complete each with one photo
  (or "checked, not needed" for if-needed items). A planner can reject a photo with a
  note, which reopens the clean as a redo on the next shift. Cleans still open after
  their day become misses, owned by that day's Morning or Closing Setup leader when a
  Setup was posted, and carry over once to the next open day (Saturday to Monday).
- **Print**: the week in the paper sheet's layout, Mon to Sat by AM and PM, for the side
  in the path (`/cleaning/<side>/week/print`).
- **Alerts**: all of these go out once per side, with the side in the title ("Cleaning,
  Front of house, Mon Oct 26") and links to that side's screens. Each morning from 6am
  #cleaning gets yesterday's done, missed and carried-over counts with the missed items
  (item and area names only, never people; misses with no posted Setup leader are
  counted), and that side's coordinators get an in-app notice when something was missed.
  Monday from 6am, #cleaning gets a "week is live" post listing the rotating cleans.
  Saturday from 10am that side's coordinators get a "plan next week" reminder. With
  nobody tagged for a side, the role-level planners get its notices. A side with nothing
  owed posts nothing. Each side has its own once-a-day guard in `job_cursors`, so one
  side failing never blocks the other. Home shows leaders today's AM and PM progress for
  each side, and the whole-store on-time trend.
- **Found and fixed** (`/cleaning/<side>/finds`): a leader who spots and fixes something no
  list covers posts a photo, the area and a one-line note. #cleaning gets the post with
  the photo, naming the area, never the person. A planner can turn a find into a
  master-list item; the find's photo becomes the item's reference photo.
- **Metrics** (`/cleaning/<side>/stats`, `cleaning.view_reports`): by month, for that
  side only, each shift leader's on-time %, misses and carry-overs (credited from the
  posted Morning and Closing Setups, listed by name, not ranked), each area's on-time %,
  the most overdue rotating cleans, and the side's weekly trend. Who owns a miss is still
  the Setup's shift leader for both sides (open: per-side owner). Every team member sees
  the whole store's on-time % on Home; nothing else.

### Waste
- Admins maintain **waste items** organized into **categories**. Item setup, item costs, and deleting
  entries need `waste.manage`, which starts at Operations Lead (Shift Supervisors log waste but do
  not manage it; owner decision 2026-10-25). Logging (`waste.log`) stays with every role.
- Anyone can log a waste entry: item + quantity (count or weight). Entries roll up
  into reports by item/category over time so leaders can see where food cost is going.

### Infractions & Accountability
- Admins define **infraction types**, each worth a number of **points**.
- Leaders issue an infraction to an employee; the recipient sees the infraction and
  its points but **not who sent it** (anonymous accountability).
- Points accumulate during an **accountability period**. A **rolling** period (e.g.
  rolling 60 days) means each infraction's points expire N days after it was issued;
  fixed-window periods are the alternative.
- Admins define **disciplinary action types** with point **thresholds** (an
  escalation ladder). When an employee's active points cross a threshold, the
  corresponding disciplinary action is triggered and recorded.
- Employees can always view their own accountability record.

### Tokens & Rewards
- Employees **earn tokens** automatically for completing to-dos/checklists.
- Leaders send **Recognitions**: tokens + a public shoutout in the Team Feed.
- Shift **Top Performer** earns a fixed bonus (default 20 tokens) + a feed shoutout.
- Anyone can **gift** their own tokens to a coworker (capped by their balance).
- A **Rewards store** lists rewards priced in tokens. Claiming a reward debits the
  balance and creates a **fulfillment task** for leaders to deliver it.
- Balance is shown on the home screen; all movements are ledgered.

### Team Feed (no chat)
- A store-wide feed of Recognitions, Top Performer shoutouts, and leader
  **Broadcasts** (announcements: rollouts, events, policy updates).
- Team members can like and comment on posts. Direct/group chat is out of scope.

### Training — Development Passports (adopted from OneClick)
The plain courses/plans model is replaced by OneClick's passport model:

- Every **position** auto-gets a **Position Passport**: the ordered list of skill
  items that prove competence there. Item types: checkmark, slider (0–100 practice
  progress), photo evidence, trainer signature, and linked **course** content
  (which is where vendor-tied training material from the KitchenIQ plan lives).
- Trainees check items off as they learn; trainers countersign signature items.
- When all items are complete, a leader verifies understanding in person and
  **stamps** the passport. Stamping requires the trainee's rating on that position
  to be at least 3 stars (see Ratings below). A stamped passport marks the person
  qualified for the position.
- **Leadership Passports** work the same way but track progression toward a
  leadership role; stamping one can automatically upgrade the person's app role
  (and therefore permissions).
- Passports make the "how do I move up" path visible to everyone: each person sees
  every passport, their progress, and exactly what remains.

### Trainee lifecycle (adopted from the Avondale Talent Hub)
One training system: everything here is a view or stage over passports and ratings,
not a second model.

- Each side of the store (FOH, Kitchen) has an **onboarding roadmap**: an ordered
  list of stations (positions) grouped into phases. Avondale's FOH roadmap runs 21
  stations across Onboarding, Ordering (Register 1/2, iPOS 1/2), Assembly (FC Bag,
  DTD, DT Bag), Staging (Mobile Cash, STAR), and Delivery (Expo, Serving, Dining,
  Mobile Host, FHK); Farmingdale's own list is an open question. A new hire is
  enrolled as a trainee on one roadmap.
- **Station grid**: a roster view, one row per trainee, one column per station
  grouped by phase. Each cell cycles Not started → In training → scored 1 to 5 with
  the trainer's initials recorded. A score writes a quick position rating (the same
  `position_ratings` the Ratings module uses) and updates the passport item progress
  for that station. Per-phase averages, an overall average, and a completed-stations
  count (e.g. 12/21) render per trainee.
- **Trainee schedule**: a week grid (trainee by day). A cell assigns a station, a
  time block, and the master or trainer running the session, plus session tags
  (Learn, Position Overview, Nug Review; the tag list is editable). Weekly hour
  totals show per trainee; the view prints for the wall.
- **Graduation**: finishing all stations on the roadmap marks the trainee a
  graduate. Thirty days later a graduation audit is due: PASS locks graduation in;
  PIP moves the person back into development with a note. The graduates list shows
  side, start and completion dates, duration, average score, and audit status.
- **Masters and leadership pipelines**: progression programs are leadership
  passports whose items are the program's stages (Avondale's Masters run: Apply,
  Orientation, Review, Mock Train, Quiz, Touchpoint, Promote; leads run: Apply,
  Workbook, Field weeks 1 to 3, Mock, Promote). An enrollment carries a track (e.g.
  DT/FC/OT/Both for FOH masters, focus areas for kitchen). Completing the final
  stage stamps the passport, which can auto-upgrade the person's role (see
  Leadership Passports above).
- **Org chart**: departments (FOH, Kitchen, store level) with tiers (e.g. Area
  Leads, Ops Leads, Zone Leads, Masters), each tier carrying a goal count. Slots
  show filled or vacant (dashed) and are editable in place; stamping a pipeline
  passport auto-fills a slot in its mapped tier. Vacancy counts roll up to the
  store dashboard.

### Position Ratings (adopted from OneClick)
- Leaders rate each team member per position. Two modes: **quick rate** (single
  0–5 star score; 3.0+ = qualified) and **full rubric** (4 categories × 5 stars
  with comments) for positions needing granularity. Rubric categories are
  customizable per position.
- Each person gets an **overall average** across their rated positions. Views are
  color-coded (above store average = blue, below = red) so leaders can scan a
  skills matrix of the whole team.
- **Re-rate prompts**: 30 days after a rating on an actively-worked position, the
  system nudges a leader to re-rate, keeping scores honest.
- Ratings power **auto-placement suggestions**: when building a Setup, the app
  proposes the highest-rated available person for each position and warns when a
  slot is filled by someone under 3 stars or with an unstamped passport.

### Breaks — compliance engine (adopted from OneClick)
- **Break rules** are configurable bands: shift length range + age band → entitled
  breaks (paid rest minutes, unpaid meal minutes). New York's rules ship as the
  default preset; minors get stricter bands. Minor status derives from birthdate.
- The engine computes each working person's **entitlement** for the day, proposes a
  **break order** based on arrival times, and tracks each break through
  authorized → started → completed, recording the lag between authorization and
  actually going.
- Overdue/missed breaks alert the shift leader in real time; a compliance report
  shows pending, completed, overdue, and missed breaks over any date range.

### Highlight badges & store layout (adopted from OneClick)
- People render with **status badges** wherever they appear (setup board, rosters,
  profiles): New (recent hire), Minor (under 18), Trainee (passport in progress),
  Leader, Birthday (today/this week), Needs Break (from the break engine). Badges
  are computed, not manually managed.
- A **layout editor** lets us arrange position tiles on a canvas mirroring the
  actual store floor plan (kitchen line, boards, drive-thru, FOH), so the setup
  board reads like the restaurant. List view remains as a fallback.

### Vendors
- Directory: vendor name, category, rep contact info, account number, website, and
  notes. Read access for everyone; manage access gated by permission.

### Maintenance (modeled on UpKeep)
Researched separately from KitchenIQ — UpKeep is a CMMS (computerized maintenance
management system). The workflow we reproduce, right-sized for one store:

- **Requests**: trainers and above submit a maintenance request — title,
  description, optional equipment tag, photos (uploaded directly from the
  phone). The requester is notified as the request's status changes.
  (Originally "any team member"; restricted to trainer-and-above on
  2026-08-03 — see migration 20260803120000_maintenance_request_trainer_up.)
- **Triage**: a leader with the maintenance permission reviews the queue and either
  approves (setting priority, assignee) or declines with a reason that is
  sent back to the requester. Approval converts the request into a work order.
- **Work orders**: statuses open → in progress → on hold → complete. Every
  work order that gets created must eventually be carried through to
  Complete — cancelling and the scheduled-visit/due-date fields were removed
  by leader decision (2026-08-05; existing historical rows keep whatever
  values they already had, just no longer editable or shown). Assigned to a
  team member (in-house fix) **or** a vendor from the Vendors directory —
  a team-member assignment also surfaces the work order in that person's
  personal Task list (see "Tasks (To-Dos)" above). Carry a comment/photo
  thread (before/after shots), and record cost +
  invoice photo on completion.
- **Equipment registry**: each unit (fryer, ice machine, hood, AC, …) has a page
  with category, store area, model/serial, service vendor, install date, warranty
  expiry, attached manuals, and its full work-order history. Equipment can be
  marked *down* / *operational*; downtime spans are recorded from work orders.
- **Preventive maintenance**: time-based schedules per equipment (e.g. hood cleaning
  every 90 days) auto-generate a work order N days before due, optionally attaching
  one of our checklist templates as the procedure. Meter- and sensor-based triggers
  from UpKeep are intentionally omitted (no hardware).
- **Reporting hooks**: open/overdue work orders and down equipment surface on the
  store dashboard; reports cover time-to-resolution, spend by equipment and by
  month, and repeat-failure equipment.

### Catering (modeled on the Avondale Catering Hub)
Replicates the catering workflow already running at the Avondale store, built as a
module in this app. Farmingdale's KitchenIQ already carries catering checklists
(Catering Follow-Up, Night FOH Catering), so the workflow is proven in-house.

- **Orders**: guest name and contact, event date and time, headcount, dollar
  amount, fulfillment method (pickup, or delivery with address), a paper-goods
  yes/no, notes, and line items picked from a **menu catalog**. Menu items know
  their component breakdown (a packaged meal expands to sandwich, chips, cookie),
  which lets downstream checklists scale quantities.
- **Pipeline**: every open order sits on a kanban board with stages New →
  Confirmation call → FOH Setup → Pickup/Delivery → Follow-up → Closed. Cards move
  by drag or a stage dropdown; a "new order came in" strip highlights today's
  intake; stage changes are timestamped.
- **Stage checklists**: each order materializes editable checklists from per-stage
  default templates: confirmation call (called guest, date and time confirmed,
  headcount confirmed, menu confirmed, payment confirmed), FOH setup (serving
  utensils, sauces, dressings, toppings, chips), kitchen prep (food items, sauces,
  paper goods, drinks, utensils and napkins, special requests), and
  pickup/delivery handoff (tender out, all food packed, cold items from the
  cooler, sauces and condiments included, drinks and ice). FOH setup quantities
  auto-scale from order items and headcount; items can be added or removed per
  order.
- **Views**: a This Week calendar (day-by-day order cards for staffing and prep
  planning) and stage work queues (Confirmation Calls, FOH Setup, Pickup/Delivery)
  that show only orders sitting in that stage.
- **Stage rules**: an order moves forward one step at a time and never skips a
  stage. The Confirmation Call, FOH Setup, and Pickup/Delivery checklists must be
  complete before the order can leave that stage, and it cannot leave FOH Setup
  until its packing list is built. The day-before job builds packing lists, and it
  only moves an order to FOH Setup when its confirmation call is done. Any shift
  leader can cancel an order. A manager with `catering.override` (plus
  `catering.manage`) can move an order back one step, or restore a cancelled order
  to any active stage short of Closed. Each of those needs a reason, which is
  logged with the stage-change event. A database trigger enforces the step order and
  who may move back or restore, so a direct write cannot get around the app; the
  checklist and packing-list checks stay in the app. Cancelled orders drop off the
  board, so `/catering/cancelled` lists them, newest first, with a link to each
  order page where a manager can restore it. There is one exception to the step
  order: a manager with `catering.override` (plus `catering.manage`) can close an
  order whose event date has passed in one step from the Stale orders screen
  (`/catering/stale`). The manager gives a reason, which is logged on each order.
  That close posts nothing to Discord and queues no re-book call. Orders for
  today or later still move one step at a time.
- **Contacts and follow-up**: every guest becomes a contact carrying order count,
  lifetime spend, and last event date. Closing an order queues a follow-up call to
  re-book; the History page lists follow-ups due and the full order history with
  period filters (month, quarter, year, all time).
- **Analytics**: total orders, total revenue, average order, repeat-guest
  percentage, revenue by week, busiest days, top guests.
- **Discord**: catering events route like every other event (a new order or a
  stage change can post to a catering channel).
- **Driver reservations** (asked for by the store's boss, 2026-10-25): every
  delivery order needs a driver reserved in Chick-fil-A's Roadway site, and an
  ezCater order in the ezCater app as well as Roadway (the store re-keys
  ezCater orders into CFA online, so they arrive like any other order and
  reach Roadway too). Neither app connects to this one, so a leader reserves
  there and then marks the order reserved here, picking one or more drivers.
  Every reminder, the picker, and the driver's notice name the apps the order
  needs ("ezCater + Roadway"). Each delivery order carries a platform, Roadway by default;
  anyone who can edit orders flips it to ezCater. Marking, swapping, and
  clearing drivers, and keeping the driver roster, need `catering.drivers`
  (Shift Supervisor and above). The roster lists approved drivers with car size
  (small or large) and which apps they have; the picker lists drivers on that
  day's posted setups first and warns when a large order has no large car. A
  reserved driver gets a notification, and on the delivery day a card on Home.
  Order changes after a reservation (time, address, cancel) leave it alone.
  `/catering/drivers` lists today's, tomorrow's, and this week's delivery
  orders with open ones first.
- **Driver reminders**: only orders with no driver are ever listed, in store
  time, and Sunday is closed, so Saturday's night pass covers Monday.
  - Night pass: a 7 PM ping and a 10 PM last call to the posted Night shift
    leader, listing the next open day's open deliveries.
  - Morning pass: a 7 AM ping and an 8 AM last call to the posted Morning
    shift leader, listing today's.
  - Same day: an order that arrives after 8 AM on its delivery day pings the
    leader of the daypart in progress right away, and any open order pings
    that leader 60 minutes before its delivery time (skipped when a leader was
    pinged about it in the previous 10 minutes).
  - Escalations go to one escalation contact (set by `settings.manage`) and the
    leaders Discord channel: at 6 AM for orders still open since the 10 PM last
    call, and 30 minutes before delivery for any order still open.
  - With no posted leader for the daypart, the ping goes to the escalation
    contact and says so. Leader pings also post to the catering channel.
  - Each reminder goes out once per order, even across overlapping cron runs,
    and one missed during downtime still goes out while its window is open.
    An open order moved to another day gets its reminders again; one moved
    to another time on the same day gets its 60 and 30 minute reminders
    again. On go-live day, deliveries that were already in the app are left
    alone, since some were reserved in Roadway before the app knew.
- **Driver scorecard**: on the analytics page, for `catering.drivers` holders only (it names leaders), week by week: delivery orders,
  the share reserved with no escalation, escalations by pass and by the leader
  who got the last ping before each, and the list of escalations. It is for
  review with leaders; nothing is penalized automatically.

### Guest Recovery (added 2026-11-02, modeled on the Avondale Guest Recovery screen)
When a guest calls about a wrong or missing order, a leader logs it here and the guest
gets a link and QR code by email and text. On their next visit a leader scans the QR and
hands over what was missed.
- **Log** (`/guest-recovery/new`, `guest_recovery.log`): guest name, phone, email and
  order number (all four required), an optional note, a consent tick ("guest OK'd a text";
  email needs no tick),
  and the missing items picked from the store's recovery menu (a free-text "other" line
  covers anything not listed). Confirming saves the recovery and sends in the same step.
- **Send**: email and text each go once per recovery (claim-before-send, a send log row
  per attempt). A failed or unconfigured channel shows on the card with Resend; the link
  can also be copied. Texting stays off until `GUEST_SMS_ENABLED` is set (carrier
  registration takes days); until then the card offers a copy-the-text button.
  No promos in these messages. First text names the store and says "Reply STOP to opt out".
  Replies reach `/api/inbound/twilio-sms` (public path, checked by Twilio's request signature
  and `TWILIO_AUTH_TOKEN`): STOP adds the number to `guest_sms_optouts`, START removes it.
  Twilio sends its own STOP and HELP confirmations, so the route answers with an empty message.
- **The link** (`/recover/<token>`, public): a random 64-character token, never an id.
  Shows the guest's first name, the items and "This store only, receipt required". A signed-in
  leader who opens it is sent to the leader screen instead. It also names the team
  member the guest hears from ("All the best, <name>"), as the email does: the leader who
  logged the recovery, or for an app guest the person the reward is assigned to. Only the
  name is shown, never other staff detail. Nothing else about the recovery or other guests is
  readable without signing in.
- **Scan** (`/guest-recovery/scan`, `guest_recovery.log`): scan a guest's QR in the app, or
  paste their link or code. Only the 64-character token is taken from what was scanned, and
  the app opens `/recover/<token>` itself, so a QR holding some other address goes nowhere.
  On the Menu hub Guest Recovery is its own section with four rows, like Maintenance and
  the two Cleaning sections (Back of house, Front of house): Recoveries (tabs Current and Stats; Stats is for managers), Log a missing
  order, Scan a code, and Menu & settings (tabs Menu items, Settings).
- **Item changes and the fault check** (2026-11-09): sandwiches, wraps and salads take
  changes (no pickles, extra sauce, grilled nuggets); nuggets, strips, sides, drinks and
  desserts do not. A menu item carries `modifiable`, an ingredient list guests can leave
  off and an add-on list, all editable by `guest_recovery.manage` on the menu screen
  (seeded defaults are a starting point). On the log form an item that takes changes shows
  tap-to-remove chips, add-on chips and a short note, and each add starts its own line so
  two sandwiches can differ. The database checks every removal and addition against that
  item's own lists. Changes appear in the guest's email, text, link and the leader screens.
  When an item has changes, or the reason is Wrong item, two receipt questions show: did the
  receipt or sticker show what the guest ordered, and did the item in the box match it. The
  app derives the likely source from them (receipt wrong = order entry; receipt right, item
  not matching = made wrong, kitchen or primary; both right = bagging or hand-off; blank
  = not sure) and stores it on the item. Stats shows counts by source and by item family
  (voided recoveries left out).
- **Reason and path** (required on the log form): one tap for why they called (Missing item,
  Wrong item, Quality problem, Took too long, Other), and whether the guest has the Chick-fil-A
  app. No app is the normal flow. App guests ("Spotlight") get an instant email and text saying
  their reward comes within 48 hours, with no QR; their recovery is assigned to the overseer
  (the backup while the overseer is marked off), who is told in-app with no guest details and
  sends the reward by hand. If the guest's app account does not come up, one tap switches them
  to the normal email, text and QR (sent once, own claim kind, fresh expiry). The assignee can
  tag another leader in.
- **Expiry**: each recovery stores `expires_at` (logged time plus the expiry setting, default
  90 days; changing the setting affects new recoveries only). The guest page and the messages
  show the date. An expired code never errors: the guest page and the redeem screen still show
  the items under a large red EXPIRED banner, and Given takes a second confirming tap.
- **Settings** (`/guest-recovery/menu/settings`, `guest_recovery.manage`): expiry days, overseer,
  backup, and the store phone number shown to app guests (blank clears it; the
  `GUEST_STORE_PHONE` variable is only a fallback). The overseer can mark themselves off
  from the list screen.
- **Repeat guests**: another recovery for the same phone or email within 90 days. Cards show
  "2nd recovery in 90 days"; Stats shows how many recoveries were repeats and how many guests.
- **Redeem** (`/guest-recovery/<id>`): guest, items, receipt reminder, Given and Void.
  Given and Void only move a recovery that is still owed, so a second scan or a double tap
  changes nothing and says "already handed over".
- **List** (`/guest-recovery`): still owed first (oldest on top), recently given and voided
  below, search by name or order number.
- **Reporting** (`/guest-recovery/reporting`, `guest_recovery.manage`): by month, recoveries,
  still owed, picked up %, voided, typical time to send and to pick up; items most often
  missing (grouped by family, so all sizes of Mac & Cheese count together); daypart and
  weekday; logged by leader; follow-through (sent within 15 minutes, still owed over 7 days).
- **Menu** (`/guest-recovery/menu`, `guest_recovery.manage`): the recovery menu is its own
  list, seeded with the Chick-fil-A menu, separate from the catering menu. Add and hide items.
- Privacy: guest email and phone are only read by signed-in holders of `guest_recovery.log`.
  They never go to Discord, logs, URLs or event payloads. Guest recoveries post no events.

### Reporting
- **Store dashboard**: at-a-glance action items and insights (overdue to-dos, flagged
  checklist answers, waste spikes, pending reward claims, employees near disciplinary
  thresholds).
- Per-module reports: checklist completion & failures, waste by item/category/period,
  accountability summaries, token/reward activity, training completion.
- CSV export on report tables.

### Notifications
- Events: to-do assigned, setup posted (you're on a position), infraction received,
  disciplinary action triggered, recognition/shoutout received, reward claim status,
  training assigned, follow-up assigned.
- Delivery: in-app notification center (bell + unread badge) and Web Push via service
  worker (users on iPhone must add the PWA to their home screen; the app will
  prompt with instructions).

### Discord integration
Discord is the store's chat, so the app pushes operational events into it instead
of building messaging:

- **Transport**: Discord **incoming webhooks** — an admin creates a webhook per
  channel in the Discord server settings and pastes each URL into the app's
  Discord settings page. Webhook URLs are secrets (anyone holding one can post);
  they are stored server-side only and never sent to the browser.
- **Mentions**: each profile can store a Discord user ID; messages that concern a
  person embed a real @mention so it pings them in Discord.
- **The flag**: tasks, task templates, checklist schedules, work orders, and PM
  schedules carry a `notify_discord` flag + target channel. When the item is
  created/assigned (and when it goes overdue), the app posts to that channel.
  Leaders toggle it on for the important stuff.
- **Auto-post routes** (each mappable to a channel, all editable):
  - *Overdue & incomplete* → leaders channel: task overdue, scheduled checklist
    missed at due time, break overdue, out-of-range temperature recorded.
  - *Maintenance* → #maintenance: new request submitted, work order status change,
    equipment marked down/up, PM coming due.
  - *Wins & announcements* → #team: recognitions, Top Performer, broadcasts.
  - *Reward claims* → leaders channel: claim posted so delivery happens fast.
  - *Cleaning* → #cleaning: yesterday's cleaning summary (6 AM) and the week going live
    (Monday 6 AM), each once per side of the house with the side in the title, and each
    found-and-fixed post with its photo. Item and area names only, never people.
- **Privacy rule**: infractions and disciplinary events never auto-post; the only
  allowed routing for them is an explicitly-configured private leaders channel,
  and even then without point details — just "X received an infraction".
- **Reliability**: events write to a `discord_outbox` table and a worker delivers
  with retry/backoff, so a Discord outage never blocks or loses app actions.
- **Upgrade path**: routes are keyed by event type, not by transport, so a Discord
  bot (for private DMs) can replace webhooks later without schema changes.

## Technical architecture

```
Browser (PWA: manifest + service worker + web push)
   │
   ▼
Next.js App Router on Vercel
   ├─ React Server Components for reads
   ├─ Server Actions / route handlers for writes
   └─ Web Push sender (VAPID) in route handlers / cron
   │
   ▼
Supabase
   ├─ Postgres (all app data; RLS on every table)
   ├─ Auth (email/password; JWT carries role)
   ├─ Realtime (feed, tasks, setup posts, notifications)
   ├─ Storage (avatars, checklist answer photos, training/vendor files)
   └─ pg_cron / scheduled functions (daily checklist-run generation,
      rolling point expiry, overdue task flags)
```

- **AuthZ model**: `roles` → `role_permissions` (permission keys). RLS policies check
  permission membership via a `has_permission(key)` SQL helper. UI hides what the
  role can't do; RLS enforces it.
- **Recurring work generation**: a nightly job materializes the day's checklist runs
  and recurring tasks from schedules; posting a Setup materializes position-linked
  assignments immediately.
- **Token integrity**: balances are never stored — always the sum of an append-only
  `token_transactions` ledger; redemptions validate balance in a transaction.
- **Anonymity**: `infractions.issued_by` is stored for audit but excluded from the
  recipient-facing API/RLS view.

## Data model (Postgres)

Core:
- `stores` (id, name, timezone) — single row for now
- `profiles` (id → auth.users, store_id, name, email, phone, avatar_url, role_id, active, birthdate, hired_on) — birthdate drives Minor badge + break rules; hired_on drives New badge
- `roles` (id, name, is_system) / `role_permissions` (role_id, permission_key)
- `teams` (id, name) / `team_members` (team_id, user_id)

Shifts & setups:
- `day_parts` (id, name, start_time, end_time, sort)
- `position_groups` (id, name, sort) / `positions` (id, group_id, name, sort)
- `setup_templates` (id, name, day_part_id) / `setup_template_positions` (template_id, position_id, sort)
- `setups` (id, date, day_part_id, template_id, shift_leader_id, posted_at, posted_by)
- `setup_assignments` (setup_id, position_id, user_id, arrival_time, scheduled_end) — arrival_time feeds break sequencing; arrival_time → scheduled_end is the shift length the break rule is measured against (falls back to the day-part end); auto-place suggestions rank candidates by position rating
- `shift_notes` (setup_id, author_id, body, created_at)
- `store_layouts` (id, name, day_part_id, active) / `layout_tiles` (layout_id, position_id, x, y, w, h, area_label) — visual setup board
- `break_rules` (id, min_shift_minutes, max_shift_minutes, age_band: adult|minor, rest_minutes_paid, meal_minutes_unpaid, sort) — NY presets seeded
- `breaks` (id, setup_id, user_id, rule_id, kind: rest|meal, sequence, authorized_at, started_at, ended_at, status: pending|authorized|active|completed|overdue|missed)

Ratings & passports:
- `rating_rubrics` (id, position_id, category_1..4 names) — optional per-position rubric
- `position_ratings` (id, user_id, position_id, stars numeric, category_scores jsonb, comment, rated_by, rated_at, is_current)
- `rerate_prompts` (id, user_id, position_id, due_on, resolved_at) — generated 30 days after a current rating on an active position
- `passports` (id, kind: position|leadership, position_id, target_role_id, name, active) — auto-created per position
- `passport_items` (id, passport_id, sort, type: check|slider|photo|signature|course, label, course_id)
- `passport_enrollments` (id, passport_id, user_id, started_at, stamped_by, stamped_at, track): track holds the pipeline variant (DT/FC/OT/Both, kitchen focus areas)
- `passport_item_progress` (enrollment_id, item_id, value jsonb, photo_url, signed_by, completed_at)

Trainee lifecycle (views and stages over passports):
- `onboarding_roadmaps` (id, side: foh|kitchen, name, active)
- `roadmap_stations` (id, roadmap_id, position_id, phase, sort): phase is the grid column group (Onboarding, Ordering, Assembly, Staging, Delivery)
- `trainee_enrollments` (id, user_id, roadmap_id, started_on, status: active|graduated|pip, graduated_on)
- `station_progress` (enrollment_id, roadmap_station_id, status: not_started|in_training|scored, score, scored_by, scored_at): scoring also writes a `position_ratings` row and passport item progress
- `graduation_audits` (id, enrollment_id, due_on, result: pass|pip, notes, recorded_by, recorded_at): due_on = graduated_on + 30 days
- `training_sessions` (id, enrollment_id, date, position_id, start_time, end_time, trainer_user_id, tags text[], note): the trainee week schedule; tags default to Learn, Position Overview, Nug Review
- `org_tiers` (id, department: foh|kitchen|store, name, goal_count, sort)
- `org_slots` (id, tier_id, user_id, label, sort): vacant when user_id is null; `passports.org_tier_id` maps a pipeline passport to the tier its stamp fills

Checklists:
- `food_items` (id, name, cold_min_f, cold_max_f, hot_min_f, hot_max_f): KitchenIQ holds separate cold-holding and hot-holding compliant ranges per item (e.g. cold 33 to 41°F, hot 140 to 210°F); a temperature question picks which holding mode applies
- `checklist_templates` (id, name, description, active)
- `checklist_sections` (id, template_id, name, sort)
- `checklist_questions` (id, section_id, sort, type: yes_no|number|temperature|text|multi_choice, prompt, allow_na, choices jsonb, food_item_id, corrective_actions text, photo_required, token_value)
- `checklist_schedules` (id, template_id, frequency: daily|weekly|monthly|persistent, days_of_week int[], day_of_month, day_part_id, start_time, due_time, assign_position_id, assign_team_id, alert_on_incomplete bool) — persistent runs are always available; incomplete scheduled runs alert leaders at due time
- `checklist_runs` (id, template_id, schedule_id, run_date, day_part_id, assigned_user_id, assigned_position_id, status, started_at, completed_at, completed_by)
- `checklist_answers` (id, run_id, question_id, value jsonb, is_na, flagged, corrective_action_note, comment, photo_url, answered_by, answered_at)
- `follow_ups` (id, source_answer_id, description, assigned_to, due_at, status, resolved_at, resolved_by)

Tasks:
- `task_templates` (id, title, description, frequency, days_of_week int[], day_part_id, start_time, due_time, assign_position_id, assign_user_id, token_value, active)
- `tasks` (id, template_id?, kind: adhoc|recurring|reward_fulfillment|follow_up|lead_duty, title, description, date, day_part_id, start_time, due_at, assigned_user_id, assigned_position_id, setup_id, status, completed_by, completed_at, token_value, created_by, ref jsonb)

Cleaning:
- `cleaning_zones` (id, name, color, side: foh|boh, areas, sort, active): one row per area; areas = its color group; active = on the weekly board
- `cleaning_items` (id, zone_id, name, kind: constant|variable, days_of_week int[], half: am|pm|either, interval_weeks, start_on, if_needed, note, status: draft|active|retired, created_by, approved_by, approved_at, sort)
- `cleaning_item_photos` (id = the phone's photo id, item_id, storage_path, markup jsonb, kind, capture_source: live|file, captured_at, created_at, taken_by)
- `cleaning_coordinators` (user_id, side: foh|boh, added_by, added_at): the planning tag, primary key (user_id, side), one row per person per side

Guest Recovery:
- `recovery_menu_items` (id, name, family, category, sort, active, modifiable, ingredients, addons): the recovery menu; `family` groups sizes for reporting
- `guest_recoveries` (id, submission_id unique, token unique, guest_name, guest_email, guest_phone, order_number, note, status: owed|given|void, sms_consent, logged_by, created_at, given_at, given_by, voided_at, voided_by)
- `guest_recovery_items` (id, recovery_id, menu_item_id, name, family, qty, removed, added, mod_note, receipt_ok, item_ok, fault_source): name and family are snapshots so a renamed menu item does not rewrite history
- `guest_recovery_sends` (id, recovery_id, channel: email|sms, kind: initial|resend, status: sending|sent|failed|skipped, error, sent_at, created_at): written only by the server; one initial send per channel
- `guest_recoveries` also has: reason (missing_item|wrong_item|quality|too_slow|other, null on old rows), path (standard|spotlight), expires_at, assigned_to (the Spotlight owner)
- `guest_recovery_settings` (id, expiry_days, overseer_id, backup_id, overseer_off, updated_by, updated_at): one row, changed only through database functions
- `guest_recovery_sends.kind` also allows `switch` (a Spotlight guest moved to the normal message, once)
- `guest_sms_optouts` (phone, opted_out_at): numbers the carrier reported as opted out; never texted again
- `cleaning_slot_caps` (side: foh|boh, weekday 1-6, half: am|pm, max_variables, default 2): primary key (side, weekday, half), one grid per side
- `cleaning_weeks` (id, week_start unique Monday, build_started_at, built_at, published_at)
- `cleaning_assignments` (id, week_start, item_id, date, half: am|pm, origin: constant|auto|manual|carry_over|redo, carried_from_id, status: planned|done|not_needed|skipped|missed, skip_reason, owner_user_id, completed_by, completed_at, photo_path, rejected_by, rejected_at, reject_note): unique (item_id, date, half)
- View `cleaning_item_last_done` (item_id, last_done_at): last counted clean, never stored
- `cleaning_atd_finds` (id = the phone's photo id, zone_id, note, photo_path, posted_by, posted_at, converted_item_id): the found-and-fixed log
- Function `cleaning_store_trend(p_weeks, p_side default null)`: week_start, owed, on_time, missed for ended days, for one side or (no side) the whole store; counts only, so any signed-in user may call it
- Functions `can_plan_cleaning_side(p_side)`, `cleaning_zone_side(zone_id)`, `cleaning_item_side(item_id)`: planner writes on zones, items, photos, assignments, caps and finds check the side of the row they touch; `can_plan_cleaning()` means "plans at least one side"

Waste:
- `waste_categories` (id, name, sort)
- `waste_items` (id, category_id, name, unit: each|lb|oz, unit_cost numeric?)
- `waste_entries` (id, item_id, quantity numeric, day_part_id, note, logged_by, logged_at)

Accountability:
- `accountability_settings` (period_kind: rolling|fixed, period_days)
- `infraction_types` (id, name, points, description, active)
- `infractions` (id, user_id, type_id, points, note, issued_by, issued_at, expires_at)
- `disciplinary_action_types` (id, name, threshold_points, description, sort)
- `disciplinary_actions` (id, user_id, type_id, triggered_at, status, note, acknowledged_at)

Tokens & rewards:
- `token_earning_rules` (event_key, amount) — e.g. task_complete, checklist_complete, top_performer
- `token_transactions` (id, user_id, delta, kind: earn|recognition|top_performer|gift_in|gift_out|redeem|adjust, ref jsonb, note, created_by, created_at)
- `rewards` (id, name, description, image_url, token_cost, active, stock)
- `reward_claims` (id, reward_id, user_id, cost, status: pending|delivered|cancelled, fulfillment_task_id, claimed_at, delivered_at, delivered_by)

Feed:
- `feed_posts` (id, kind: recognition|top_performer|broadcast, author_id, subject_user_id, body, tokens_awarded, created_at)
- `feed_likes` (post_id, user_id) / `feed_comments` (id, post_id, author_id, body, created_at)

Courses (referenced by passport items):
- `training_courses` (id, name, description, content, vendor_id, sort)
- `course_attachments` (id, course_id, file_url, label)
- `course_feedback` (id, course_id, user_id, rating, feedback, created_at)

Vendors:
- `vendors` (id, name, category, rep_name, phone, email, account_number, website, notes, active)

Maintenance:
- `equipment` (id, name, category, area, model, serial, service_vendor_id, installed_on, warranty_expires_on, status: operational|down, photo_url, notes)
- `equipment_files` (id, equipment_id, file_url, label) — manuals, warranties
- `maintenance_requests` (id, title, description, equipment_id, area, suggested_priority, photo_urls text[], submitted_by, submitted_at, status: pending|approved|declined, declined_reason, reviewed_by, reviewed_at, work_order_id)
- `work_orders` (id, request_id, pm_schedule_id, title, description, equipment_id, priority: low|medium|high|urgent, status: open|in_progress|on_hold|complete|cancelled, assigned_user_id, vendor_id, scheduled_for, due_at, completed_at, completed_by, cost numeric, invoice_url, checklist_run_id, created_by, created_at)
- `work_order_comments` (id, work_order_id, author_id, body, photo_url, created_at)
- `equipment_downtime` (id, equipment_id, work_order_id, started_at, ended_at)
- `pm_schedules` (id, equipment_id, title, description, interval_days, lead_days, next_due_on, checklist_template_id, assign_user_id, vendor_id, priority, active)

Catering:
- `catering_menu_items` (id, name, category, components jsonb, scaling_rules jsonb, active): components list what a line item expands to; scaling_rules drive utensil/sauce quantities per headcount
- `catering_contacts` (id, name, phone, email, notes, created_at): order count, lifetime spend, and last event are computed from orders
- `catering_orders` (id, contact_id, guest_name, phone, email, event_date, event_time, headcount, amount numeric, stage: new|confirm|setup|out|followup|closed|cancelled, fulfillment: pickup|delivery, delivery_address, paper_goods bool, source, notes, created_by, created_at, stage_changed_at)
- `catering_order_items` (order_id, menu_item_id, qty)
- `catering_checklist_defaults` (id, stage: confirm|setup|kitchen_prep|out, label, sort, active): per-stage template items
- `catering_checklist_items` (id, order_id, stage, label, done bool, done_by, done_at, sort): materialized per order, add/remove allowed
- `catering_followups` (id, order_id, contact_id, due_on, done_at, outcome, note): queued when an order closes
- `catering_orders.delivery_platform` (roadway|ezcater, default roadway): where the order came from; a Roadway order's driver is reserved in Roadway, an ezCater order's in ezCater and Roadway
- `catering_drivers` (profile_id, car_size: small|large, has_roadway_app, has_ezcater_app, active, updated_by, updated_at): the driver roster
- `catering_order_drivers` (order_id, profile_id, reserved_by, reserved_at): drivers marked reserved for an order
- `catering_driver_reminders` (order_id, kind, slot, recipient_ids, folded, sent_at): one row per reminder sent, unique per (order, kind, slot), where slot is the delivery date and time so a rescheduled order is reminded again; the cron's once-only guard and the scorecard's source, readable by `catering.drivers` only
- `catering_driver_settings` (single row: escalation_profile_id, reminders_live_from): who gets driver escalations, and when reminders went live (stamped by the cron's first run; that day's earlier deliveries are left alone)

Notifications:
- `notifications` (id, user_id, kind, title, body, link, read_at, created_at)
- `push_subscriptions` (id, user_id, endpoint, p256dh, auth, created_at)

Discord:
- `profiles.discord_user_id` (added to profiles) — for @mentions
- `discord_channels` (id, name, webhook_url, purpose, active) — webhook_url server-side only, never exposed via RLS
- `discord_event_routes` (event_key, channel_id, enabled) — e.g. task_overdue, checklist_missed, break_overdue, temp_failed, maint_request, work_order_status, equipment_down, pm_due, recognition, top_performer, broadcast, reward_claim, catering_order_new, catering_stage_change, catering_driver_reminder, catering_driver_escalation
- `notify_discord` + `discord_channel_id` columns on: `tasks`, `task_templates`, `checklist_schedules`, `work_orders`, `pm_schedules`
- `discord_outbox` (id, channel_id, payload jsonb, status: pending|sent|failed, attempts, next_retry_at, created_at, sent_at)

## Page map

| Route | Purpose |
|---|---|
| `/` | Home: my positions today, my to-dos, token balance, feed highlights |
| `/checklists` | Today's runs to complete; run player UI |
| `/checklists/templates` | Build/edit templates, sections, questions, schedules (permission-gated) |
| `/tasks` | My tasks + shift pool; create ad-hoc tasks |
| `/cleaning/[side]` | Today's cleans by AM and PM for `boh` or `foh`; photo completion; planners reject for a redo. `/cleaning` and the other old `/cleaning/...` paths redirect to `/cleaning/boh/...` |
| `/cleaning/[side]/week` | Weekly cleaning board for one side; planners of that side move, skip, remove, pull in |
| `/cleaning/[side]/week/print` | The week's paper sheet for that side |
| `/cleaning/[side]/settings` | That side's slot caps, zones on the board, coordinator tags (planners of that side) |
| `/cleaning/[side]/finds` | Found-and-fixed log for that side: post a photo, area and note; planners add a find to the master list |
| `/cleaning/[side]/stats` | Cleaning metrics by month for that side: shift leaders, areas, most overdue, trend (leaders) |
| `/guest-recovery` | Guest Recovery list: still owed, recently handed over; search |
| `/guest-recovery/new` | Log a guest's missing items and send them the link and QR |
| `/guest-recovery/scan` | Scan a guest's QR in the app, or paste their link or code |
| `/guest-recovery/[id]` | Redeem screen: items, receipt reminder, Given and Void; resend |
| `/guest-recovery/reporting` | Guest Recovery stats (`guest_recovery.manage`) |
| `/guest-recovery/menu/settings` | Expiry days, Spotlight overseer and backup (`guest_recovery.manage`) |
| `/guest-recovery/menu` | The recovery menu: add and hide items (`guest_recovery.manage`) |
| `/recover/[token]` | Public guest page: items and QR code; leaders are sent to the redeem screen |
| `/cleaning/[side]/items` | That side's cleaning master list by zone with due dots; planners review walkthrough drafts |
| `/cleaning/[side]/items/[id]` | One item; an item on the other side redirects to its own side's URL |
| `/cleaning/[side]/walkthrough` | Walkthrough camera for that side's zones: photograph items, tag zone and cadence |
| `/setups` | Setup board (visual layout or list) by date/day-part; auto-place suggestions; create/assign/post; shift notes |
| `/setups/templates` | Manage setup templates, groups, positions, and the store layout editor |
| `/breaks` | Break manager: today's entitlements, sequence, authorize/start/complete, overdue alerts |
| `/ratings` | Skills matrix (people × positions, color-coded), rate/re-rate flows, re-rate queue |
| `/waste` | Quick waste logging; admin: categories/items |
| `/accountability` | Issue infractions; my record; admin: types, ladder, period settings |
| `/rewards` | Store + claims; admin: manage rewards |
| `/tokens` | Balance, history, send tokens |
| `/team` | Feed (recognitions, top performers, broadcasts), likes/comments |
| `/people` | Roster, profiles, roles & permissions, teams |
| `/training` | Passports: my progress, all passports, trainer sign-offs, leader stamping; admin: passport items, courses |
| `/training/grid` | Station grid: trainees by stations, click-to-cycle and score, phase averages |
| `/training/schedule` | Trainee week schedule: station + time + trainer per day, session tags, print view |
| `/training/graduates` | Graduates list and 30-day audits (PASS / PIP) |
| `/training/pipelines` | Masters and leadership stage pipelines with per-person progress |
| `/people/org-chart` | Editable org chart: tiers, goal counts, filled and vacant slots |
| `/vendors` | Vendor directory |
| `/maintenance` | Submit requests; triage queue; work order board & detail (comments, photos, cost) |
| `/maintenance/equipment` | Equipment registry, unit pages with history, PM schedules |
| `/catering` | Order pipeline board: stage columns, drag/dropdown moves, new-order intake |
| `/catering/week` | This Week calendar of upcoming orders |
| `/catering/confirm` | Confirmation-call queue with per-order call checklist |
| `/catering/setup` | FOH setup queue: auto-scaled setup checklists per order |
| `/catering/dispatch` | Pickup/delivery queue with handoff checklist |
| `/catering/orders/[id]` | Order detail: items, stage, all checklists, notes, guest history |
| `/catering/history` | Contacts, follow-ups due, order history with period filters |
| `/catering/cancelled` | Cancelled orders, newest first, each linking to its order page |
| `/catering/stale` | Stale orders: past-event orders still open, oldest first (200 at a time), closed by a manager with one logged reason |
| `/catering/drivers` | Driver reservations: delivery orders by day with open ones first, driver picker, roster, escalation contact |
| `/catering/analytics` | Catering volume, revenue, busiest days, top guests, weekly driver scorecard |
| `/catering/menu` | Menu item catalog admin (components, scaling rules); prices are read-only in the app |
| `/reports` | Store dashboard + per-module reports, CSV export |
| `/notifications` | Notification center |
| `/settings` | Day-parts, earning rules, store settings |
| `/settings/discord` | Register channel webhooks, map event routes, link members' Discord IDs |

## Internal build order (single delivery)

Foundation (auth, profiles, roles/permissions, day-parts, positions, PWA shell,
notifications plumbing) → Checklists + Tasks → Setups & Shifts (incl. layout
editor, badges, break engine) → Ratings → Passports + trainee lifecycle (station
grid, trainee schedule, graduates/audits, pipelines, org chart; needs ratings +
courses) → Waste → Accountability → Tokens/Rewards/Feed → Vendors → Maintenance
(needs vendors + checklists) → Catering (needs foundation only; can run in
parallel with any post-checklist phase) → Reporting dashboard → polish + seed
data + RLS audit.

## Store configuration (Farmingdale, captured from live KitchenIQ)

Captured 2026-07-06 from the store's KitchenIQ admin portal. These are the real
values the app ships seeded with.

- **Store**: Farmingdale, 1991 Broadhollow Road, Farmingdale NY 11735 (EBS 2585040).
- **Dayparts (6)**: Morning 6:00-11:00 AM, Lunch 11:00 AM-3:00 PM, Mid 3:00-5:00 PM,
  Dinner 5:00-7:00 PM, Night 7:00-11:00 PM, Closing 11:00-11:45 PM.
- **Roles (ranked 1-10)**: Location Manager, Director, Assistant Director,
  Operations Lead, Shift Supervisor, Team Leader, FOH Trainer, BOH Trainer,
  FOH Brand Ambassadors, Team Member. Per-role permissions still to map.
- **Accountability period**: rolling 60 days.
- **Infraction types (points)**: Excused Call Out 0, Coaching 0,
  Uniform/Appearance 1st Coaching 0, Uniform/Appearance 2nd Coaching 0,
  Excused Lateness 0, Performance Coaching (P5) 0, Missing Thermometer 1,
  Time Theft (P4) 4, Late to Shift (5-30 Mins) (P3&4) 5,
  Uniform/Appearance Violation (P13-15) 5, Late to Shift (30+ Mins) (P3&4) 8,
  Call Out (P3&4) 10, Violation of Standard Procedures (P5&6) 10,
  Insubordination (P5&6) 10, Cash Shortage (Cash & Coupon Policy) 10,
  Performance (P5) 20, No Call No Show (P3&4) 30, Food/Property/Money Theft
  (P6) 40. Confirm whether any additional types exist below the final
  2026-09-26 KitchenIQ screenshot before treating this as the full list.
- **Disciplinary ladder (threshold points)**: Coaching 10, Verbal Warning 20,
  Written Warning 30, 1 Week Suspension 40, Employment Review 50.
- **Rewards (token cost)**: Cookie/Brownie (TM) 25, Drink Cup (TM) 25, LTO/Iced
  Coffee (TM) 40, Treasure Box (TM) 50, Drink Cup (L) 50, Medium Side (TM) 50,
  Cookie/Brownie (L) 50. (List continues; capture the tail when seeding.)
- **Break rule (current store policy)**: one rule, scheduled 6 hours → one
  30-minute break. Far simpler than the OneClick-style engine we planned; the
  engine stays (NY-law and minor bands still preload) but this is the only rule
  active on day one.
- **Food items**: KitchenIQ tracks holding compliance as separate ranges: Cold
  Foods cold-holding 33 to 41°F, Hot Foods hot-holding 140 to 210°F. Only these
  two generic items exist today; per-item entries can come later.
- **Checklists**: 67 active templates today, sectioned with numbered questions
  (yes/no and temperature types observed). Real names include Safe Count,
  Breakfast Checklist, Suggestive Selling and Upselling, Pickles Check-in (Smart
  Shop), FOH - Closing Shift Leader, QIV - Nuggets & Strips, BOH Dishes/Dish Put
  Back/Boards/Breading/Machines Closing Checklists, Bi-Weekly Clean Prep, Prep
  Closing, Brand Ambassador WHED/Systems/Outlook Audits, and two catering ones
  (Catering Follow-Up, Night FOH Catering). Migrate these as templates.
- **Training courses**: 52 active, named by position and shift (Desserts [Shift
  1/2], Drinks [Shift 1/2], Serving [Hospitality], M-Serving, FC Serving, ...).
  These become passport-linked course items.
- **Scheduling**: KitchenIQ maps "Areas" to schedule types from an external
  scheduling provider and pulls the roster from it when leaders build setups.
  FarmingdaleIQ keeps setups internal in v1 and does not sync a provider.

## Open questions (store-specific content needed)

Answered by the KitchenIQ capture above: day-parts, infractions + ladder + period,
break rule, role list, reward names + prices, food holding ranges, checklist
inventory, course inventory. Still open:

1. **Positions**: position groups and the positions in each (FOH/BOH lists as you
   run them). The Avondale FOH station list is a starting point; confirm
   Farmingdale's stations and phase grouping for the onboarding roadmaps.
2. **Waste**: categories and items you track, and whether each is counted or
   weighed; track cost per item? (No waste config found in the KitchenIQ portal.)
3. **Tokens**: tokens per task/checklist completion and the Top Performer amount
   (default 20?). Reward prices are captured; the reward-list tail still needs
   a full export. The infraction types visible in the 2026-09-26 screenshots
   are captured above, pending confirmation that no further rows exist.
4. **Training**: passport content per position (skill items, which of the 52
   courses attach where); which leadership roles get Leadership Passports; stage
   lists and tracks for Farmingdale's Masters and lead pipelines if they differ
   from Avondale's.
5. **Ratings**: which positions need the full 4-category rubric (and the category
   names) vs. quick-rate only?
6. **Org chart**: Farmingdale's tiers and goal counts per department.
7. **Store layout**: a photo/sketch of your setup whiteboard or floor plan so the
   layout editor's default arrangement matches your store. Until then the app
   ships a SEED-DEFAULT "Main Floor (Default)" layout (front counter, drive
   thru, dining room, kitchen line, back of house) that leaders can rearrange
   tile by tile from Setup templates > Store layout.
8. **Permissions**: per-role permission differences from the defaults (role list
   itself is captured).
9. **Reports**: which reports you actually pull weekly/monthly.
10. **Branding**: app name ("FarmingdaleIQ"?), colors/logo.
11. **Screenshots**: photos of the screens the team uses most (home, a checklist
    in progress, setup board, accountability, rewards store) so layouts match
    what the team already knows; redact names.
12. **Equipment list**: your equipment (or photos of data plates) and existing
    service schedules (hood cleaning, filter changes) to seed the maintenance
    module.
13. **Discord**: your server's channel plan (which channels for tasks,
    maintenance, leaders-only alerts, team wins, catering), webhook URLs once
    created, and each member's Discord user ID (or usernames; we can help
    collect these at first login).
14. **Catering menu**: Farmingdale's catering menu items with component
    breakdowns and utensil/sauce scaling rules; where orders arrive from (phone,
    EZCater, CFA catering site) and the default checklist items per stage if they
    differ from Avondale's.
15. **Catering contacts**: export existing guest contacts and order history (from
    Avondale-style records or receipts) to seed the CRM, if wanted.

## Reference sources

Avondale reference apps (ours, live):
- [Avondale Talent Hub](https://avondale-talenthub.vercel.app/): trainee station grid, trainee schedule, graduates + 30-day audit, masters and leadership pipelines, org chart, hiring board (hiring board not adopted)
- [Avondale Catering Hub](https://avondalecatering.vercel.app/): order pipeline, stage checklists, contacts + follow-up, catering analytics

Live store data:
- Farmingdale KitchenIQ admin portal (portal.kitcheniq.ecolab.com, login required): source of the captured store configuration above

- [KitchenIQ in 2026 (support)](https://support.vsblapp.com/hc/en-us/articles/45010922078356-KitchenIQ-in-2026)
- [Intro for Leaders (support)](https://support.vsblapp.com/hc/en-us/articles/22348470922644-Intro-to-Ecolab-KitchenIQ-for-Leaders)
- [Intro for Team Members (support)](https://support.vsblapp.com/hc/en-us/articles/21769958558996-Intro-to-Ecolab-KitchenIQ-for-Team-Members)
- [Getting Started Guide (support)](https://support.vsblapp.com/hc/en-us/articles/22349992953364-Getting-Started-Guide)
- [Create a Checklist (Mobile)](https://support.vsblapp.com/hc/en-us/articles/34731496241300-Create-a-Checklist-Mobile)
- [Shift To-Dos (Checklists & Tasks)](https://support.vsblapp.com/hc/en-us/articles/22342235741844-Shift-To-Dos-Checklists-Tasks)
- [Edit Setup Template](https://support.vsblapp.com/hc/en-us/articles/22346288753044-Edit-Setup-Template) / [Create Setup (Tablet)](https://support.vsblapp.com/hc/en-us/articles/21688944973716-Create-Setup-Tablet)
- [Accountability: Disciplinary Action Types](https://support.vsblapp.com/hc/en-us/articles/21675237864852-Accountability-Settings-Add-Edit-Disciplinary-Action-Types) / [Accountability Periods](https://support.vsblapp.com/hc/en-us/articles/21771616500500-Types-of-Accountability-Periods)
- [How to Earn Tokens](https://support.vsblapp.com/hc/en-us/articles/21776805344788-How-to-Earn-Tokens) / [Redeem Tokens for Rewards](https://support.vsblapp.com/hc/en-us/articles/21775368001044-Redeem-Tokens-for-Rewards) / [Select a Top Performer](https://support.vsblapp.com/hc/en-us/articles/21687846526612-Select-a-Top-Performer)
- [Create & Edit Training Plans](https://support.vsblapp.com/hc/en-us/articles/28276269561236-Create-Edit-Training-Plans)
- [Contact a Vendor](https://support.vsblapp.com/hc/en-us/articles/21775147144212-Contact-a-Vendor) / [Vendor Bridge](https://support.vsblapp.com/hc/en-us/articles/21675666353300-How-to-Connect-Vendor-Bridge-if-enabled-for-your-organization)
- [Ecolab KitchenIQ product page](https://www.ecolab.com/offerings/fss/kitcheniq) / [App Store listing](https://apps.apple.com/us/app/ecolab-kitcheniq/id1600735829) / [Google Play listing](https://play.google.com/store/apps/details?id=com.vsblapp.vsbl&hl=en_US)

Maintenance module (UpKeep):
- [UpKeep CMMS](https://upkeep.com/) / [Work order software](https://upkeep.com/product/work-order-software/) / [Preventive maintenance](https://upkeep.com/product/preventive-maintenance/)
- [Create and manage work requests](https://help.onupkeep.com/en/articles/4730330-how-to-create-and-manage-work-requests) / [Public request portal](https://help.onupkeep.com/en/articles/4730258-how-to-utilize-your-company-request-portal) / [PM section overview](https://help.onupkeep.com/en/articles/9621157-preventive-maintenance-section-overview)

Ratings, passports, breaks, layout (OneClick):
- [OneClick site](https://www.oneclickapp.com/) / [Solutions](https://www.oneclickapp.com/solutions) / [Pricing](https://www.oneclickapp.com/pricing)
- [Training Ratings (KB)](https://kb.oneclickapp.com/training-ratings) / [Rating rubrics (KB)](https://kb.oneclickapp.com/customize-oneclickapp-training-positions-and-rating-rubrics) / [Speed Rating](http://www.oneclickapp.com/news/speed-rating-explained)
- [Development Passports (KB)](https://kb.oneclickapp.com/manage-development-passports) / [Passports for positions/leadership (KB)](https://kb.oneclickapp.com/passport-for-positions)
- [Break scheduling (KB)](https://kb.oneclickapp.com/break-scheduling) / [Break tracking](https://www.oneclickapp.com/break-tracking) / [Advanced break management](https://www.oneclickapp.com/blog/post/new-advanced-break-management-capabilities-ensure-labor-law-compliance-and-reduce-break-policy-abuse)
- [Assigning checklists (KB)](https://kb.oneclickapp.com/assigning-checklists) / [Layout editor release](https://www.oneclickapp.com/blog/major-release-create-schedules-with-a-single-click-layout-editor-checklists-more) / [Default layout times (KB)](https://kb.oneclickapp.com/default-layout-time-strategy)
- [Moola (KB)](https://kb.oneclickapp.com/moola) / [Infractions (KB)](https://kb.oneclickapp.com/infractions)
