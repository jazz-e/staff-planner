# Shift Planner – Staff Rota Web App (Tauri-ready)

A web app for recording staff AM/PM availability and building a weekly rota across several sites, based on the Shift Planner Solution Design Document v0.1.
It runs in the browser now and is built so it can later be wrapped as a Tauri desktop app.

## Who it's for
- **Admin**: looks after sites, staff, the AM/PM settings and coverage rules. Has full access.
- **Creator (Planner/Manager)**: sees everyone's availability, assigns staff to sites, and saves, publishes and unpublishes the weekly rota.
- **Staff**: record their own availability and view the published rota.

## Core features and experience
- **Choose who you are (no real login for now)**: the start screen lists people grouped as Admin, Creator and Staff. Picking one opens the app as that person, with that role's screens. There are no passwords. richardjohnson@halesowen.ac.uk is set up as the first Admin. Real sign-in can be added later.
- **Home**: picker for the week (weeks start Monday), the rota's status (Draft or Published, plus version number), and action cards for the role. Alerts show missing availability, an unpublished rota or coverage gaps.
- **My Availability (Staff)**: a Monday–Sunday week with AM and PM for each day. Each slot is set to Available, Unavailable or Limited, with an optional note. Staff can copy last week, clear the week, save a draft or submit. Each person has one record per date and period, so nothing is duplicated. Staff can only edit their own future weeks.
- **My Rota (Staff)**: shows "My shifts" by default. A switch changes it to "Full rota", which shows all sites. Only published rotas appear here.
- **Weekly Planner (Creator)**: a grid with one row per site, split into AM and PM, and one column per day. Each cell shows "assigned / required" and is labelled Covered, Gap or Over. Clicking a cell opens a side panel listing staff who are Available or Limited for that slot. The panel shows each person's shifts so far that week, their default site and their note. Unavailable staff cannot be assigned. Limited staff trigger a warning that the creator must confirm. Nobody can be booked twice in the same date and period. The grid can be filtered by site, period and staff, or searched by name. Assignments can be removed or moved.
- **Coverage Dashboard (Creator)**: shows gaps, sites with too many people, and available staff who have not been used. It also shows how many shifts each person has that week.
- **Publish & Review (Creator)**: shows counts of gaps, Limited assignments and staff who haven't submitted availability. A rota with gaps can still be published, but the creator must type a reason, which is saved with that version. Each publish records who published it, when, and an increasing version number. Published rotas are locked until a creator switches them back to Draft. Changes made after that appear as a change list on the next version.
- **Sharing (instead of notifications)**: a published week can be exported as a spreadsheet (Excel) or a printable PDF, laid out by site, day and period. Creators can share the file however they like. The app sends no emails.
- **Administration (Admin)**: add, edit or deactivate staff and sites, and choose each person's role (Admin, Creator or Staff). Sites have a short code, display order, colour, and AM and PM required numbers. Staff have a default site and a "can work reception" setting. Inactive people and sites stay in old rotas but can't be picked for new ones. The Admin also sets the AM/PM times and whether weekends show in the planner.

## User flow
1. Open the app and choose a person. The role's screens appear.
2. Staff enter next week's availability (or copy last week) and submit.
3. A creator opens the Weekly Planner, fills each site's AM/PM slots from the available staff and watches coverage update.
4. The creator reviews issues, adds a reason if there are gaps, and publishes. The version goes up.
5. The creator exports the published week to Excel or PDF and shares it.
6. Staff open My Rota to see their own shifts or the full rota.
7. The Admin keeps sites, staff, roles and coverage numbers up to date.

## UI/UX feel
- A calm, professional work tool built for desktop and tablet first, and still usable on a phone.
- A clear grid with a sticky week header. Every status has a text label and an icon as well as a colour.
- Buttons and other targets are at least 44px, the base font is 14–16px, focus is clearly visible, keyboard order makes sense and contrast meets WCAG 2.2 AA.
- Deleting or unpublishing asks for confirmation first. Saves and errors show clear messages.
- No browser-only tricks are used, so the same interface will work inside a Tauri desktop window.

## Implementation phases
**Phase 1 – MVP (built now)**
- Person picker for each role, Home, My Availability (including copy and clear week), My Rota (with the My shifts / Full rota switch), Weekly Planner with all the booking rules, Coverage Dashboard, Publish & Review (gap reasons, version history, unpublish) and Excel/PDF export.
- Administration for sites, staff, roles, coverage numbers and AM/PM settings.
- Starter data: the four sites (Trinity Point, Whittingham Road, Coombs Wood, Shenstone), the first Admin, and clearly marked sample staff that can be edited or removed.

**Phase 2**
- Real sign-in, open only to invited emails, with each role enforced on the server.
- A warning when two creators edit the same slot at once.
- Optional email notifications and Thursday availability reminders.
- More reports: assignment spread over a date range, and publishing quality (gaps, late changes, exceptions).

**Phase 3**
- Package as a Tauri desktop app (Windows/macOS) that connects to the hosted backend.
- Archive weeks older than an agreed time (for example 24 months), plus an admin diagnostics screen.
- Optional link to the leave/holiday system.

## Assumptions
- With login skipped, anyone who opens the app can choose any person, including Admin. It is suitable for trials only, not live staff data, until Phase 2 sign-in is added.
- "Creator" is the role the document calls Planner/Manager. The optional Read-only Viewer role is left out.
- The week runs Monday to Sunday, and weekends are shown by default. The Admin can hide them.
- AM and PM have one set of times for all sites: AM 08:30–12:30 and PM 12:30–17:00 to start with. The Admin can change them.
- Each site starts with 1 person required for AM and 1 for PM, as in the wireframe. The Admin can change these.
- Staff can only be assigned to a slot they marked Available or Limited. If they haven't submitted availability, they can't be assigned.
- Any creator can edit any site. Sites are not restricted to particular creators.
- Availability is working availability only. No leave, health or HR reasons are stored.
- Times and dates use UK format and the Europe/London time zone.
- Payroll, timesheets, clock-in, automatic shift allocation and an agency portal are not included, as the document states.
