# Shift Planner – PRD

## Original problem statement
"create a web app that can be converted to a Tauri App based on the document provided. The goal is to have a Staff rota app with login for admin, creator and staff view. Make no assumptions ask questions before implementation if needed."
(Document: Shift Planner Power Apps Solution Design Document v0.1. Approved plan: person picker instead of login for now; Admin / Creator / Staff roles; Excel/PDF export instead of notifications.)

## Architecture
- React (CRA + shadcn, HashRouter for Tauri-friendliness) + FastAPI + MongoDB.
- Acting person sent as `X-Person-Id` header; server checks role per endpoint (trial mode, no passwords).
- Collections: people, sites, settings, availability (unique person+date+period), assignments (unique person+date+period), rota_weeks, rota_versions (snapshot + change list).
- Coverage computed server-side (`compute_coverage`). Exports via openpyxl / reportlab (`backend/exports.py`).

## User personas
Admin (full access + administration), Creator (planner/manager), Staff (availability + published rota).

## Core requirements (static)
Mon–Sun AM/PM availability (Available/Unavailable/Limited + note), weekly planner with coverage rules, no double booking, Limited confirmation, publish with versioning/locking/gap reason, unpublish, change list, Excel/PDF export, admin for staff/sites/roles/settings, UK dates, Europe/London.

## Implemented (2026-12-03)
- Phase 1 MVP complete: person picker, Home, My Availability, My Rota, Weekly Planner + assign drawer, Coverage Dashboard, Publish & Review, exports, Administration, seed data (4 sites, admin Richard Johnson, sample creators/staff with sample availability).
- Tested: backend 20/20, all frontend flows passed. Follow-up fixes: 400 on bad dates, hidden-weekend assignments blocked, toasts moved to bottom, staff-only counts/filters, coverage list alignment.

## Backlog
- P0 (Phase 2): real sign-in limited to invited emails with server-enforced roles.
- P1: concurrent-edit warning; optional email notifications + Thursday reminders; date-range reports.
- P2 (Phase 3): Tauri packaging (Windows/macOS), archiving after retention period, admin diagnostics, leave system link.

## Next tasks
Real sign-in (Phase 2), then Tauri packaging.
