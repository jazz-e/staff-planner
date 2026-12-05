import asyncio
import hashlib
import hmac
import io
import logging
import os
import secrets
import time
import uuid
from contextlib import suppress
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import List, Literal, Optional
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from pymongo import ASCENDING, IndexModel
from pymongo.errors import DuplicateKeyError
from starlette.middleware.cors import CORSMiddleware

from exports import build_pdf, build_xlsx
from storage import create_database

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

client, db, embedded_store = create_database()
LONDON = ZoneInfo("Europe/London")
PERIODS = ["AM", "PM"]
ROLES = ["admin", "creator", "staff", "viewer"]
login_attempts: dict[str, list[float]] = {}

INDEXES: dict[str, list[IndexModel]] = {
    "people": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "sites": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "availability": [
        IndexModel([("person_id", ASCENDING), ("work_date", ASCENDING), ("period", ASCENDING)], name="avail_key", unique=True),
        IndexModel([("work_date", ASCENDING)], name="work_date"),
    ],
    "assignments": [
        IndexModel([("person_id", ASCENDING), ("work_date", ASCENDING), ("period", ASCENDING)], name="assign_key", unique=True),
        IndexModel([("week_start", ASCENDING)], name="week_start"),
    ],
    "rota_weeks": [IndexModel([("week_start", ASCENDING)], name="week_start", unique=True)],
    "rota_versions": [IndexModel([("week_start", ASCENDING), ("version", ASCENDING)], name="week_version", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
api = APIRouter(prefix="/api")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def today_london() -> date:
    return datetime.now(LONDON).date()


def parse_week(week_start: str) -> date:
    try:
        d = date.fromisoformat(week_start)
    except ValueError:
        raise HTTPException(400, "Invalid week date")
    return d - timedelta(days=d.weekday())


def parse_day(s: str) -> date:
    try:
        return date.fromisoformat(s)
    except ValueError:
        raise HTTPException(400, "Invalid date")


async def check_visible_day(d: date):
    if d.weekday() >= 5 and not (await get_settings())["show_weekends"]:
        raise HTTPException(400, "Weekends are hidden in the planner")


def week_dates(monday: date, show_weekends: bool = True) -> List[str]:
    n = 7 if show_weekends else 5
    return [(monday + timedelta(days=i)).isoformat() for i in range(n)]


# ---------- models ----------
class PersonIn(BaseModel):
    name: str = Field(min_length=1)
    email: str = ""
    role: Literal["admin", "creator", "staff", "viewer"] = "staff"
    staff_ref: str = ""
    default_site_id: Optional[str] = None
    active: bool = True
    can_work_reception: bool = False
    notes: str = ""


class SiteIn(BaseModel):
    name: str = Field(min_length=1)
    code: str = Field(min_length=1, max_length=6)
    active: bool = True
    display_order: int = 1
    am_required: int = Field(1, ge=0, le=50)
    pm_required: int = Field(1, ge=0, le=50)
    colour: str = "#0f766e"


class SettingsIn(BaseModel):
    am_start: str
    am_end: str
    pm_start: str
    pm_end: str
    show_weekends: bool


class SlotIn(BaseModel):
    work_date: str
    period: Literal["AM", "PM"]
    status: Optional[Literal["available", "limited", "unavailable"]] = None
    note: str = ""


class AvailabilityWeekIn(BaseModel):
    person_id: str
    week_start: str
    slots: List[SlotIn]
    submit: bool = False
    source_week: Optional[str] = None


class AssignmentIn(BaseModel):
    work_date: str
    period: Literal["AM", "PM"]
    site_id: str
    person_id: str
    confirm_limited: bool = False
    manager_note: str = ""


class MoveIn(BaseModel):
    site_id: str
    work_date: Optional[str] = None
    period: Optional[Literal["AM", "PM"]] = None
    confirm_limited: bool = False


class PublishIn(BaseModel):
    gap_reason: str = ""


class CredentialsIn(BaseModel):
    person_id: str
    password: str = Field(min_length=12, max_length=1024)


class PasswordIn(BaseModel):
    password: str = Field(min_length=12, max_length=1024)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 600_000)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$", 1)
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 600_000)
    return hmac.compare_digest(actual.hex(), digest)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def new_session(person_id: str, password_hash: str) -> dict:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
    await db.auth_sessions.delete_many({"expires": {"$lte": now_iso()}})
    await db.auth_sessions.insert_one({
        "_id": token_hash(token), "person_id": person_id, "expires": expires,
        "credential_version": token_hash(password_hash),
    })
    return {"token": token, "person_id": person_id}


# ---------- actor ----------
async def get_actor(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in first")
    token = authorization[7:]
    session = await db.auth_sessions.find_one({"_id": token_hash(token), "expires": {"$gt": now_iso()}})
    if not session:
        raise HTTPException(401, "Session expired or invalid")
    credential = await db.auth_credentials.find_one({"person_id": session["person_id"]})
    if not credential or session.get("credential_version") != token_hash(credential["password_hash"]):
        raise HTTPException(401, "Session expired or invalid")
    person = await db.people.find_one({"id": session["person_id"], "active": True}, {"_id": 0})
    if not person:
        raise HTTPException(401, "Person not found or inactive")
    return person


def require(actor: dict, *roles: str) -> None:
    if actor["role"] not in roles:
        raise HTTPException(403, "Your role cannot do this")


async def get_settings() -> dict:
    s = await db.settings.find_one({"id": "global"}, {"_id": 0})
    return s


@api.get("/auth/profiles")
async def auth_profiles():
    profiles = await db.people.find({"active": True}, {"_id": 0, "id": 1, "name": 1, "role": 1}).sort("name", 1).to_list(1000)
    return {"profiles": profiles, "setup_required": not bool(await db.auth_credentials.find_one({"_id": "bootstrap"}))}


@api.post("/auth/setup")
async def auth_setup(body: CredentialsIn):
    person = await db.people.find_one({"id": body.person_id, "role": "admin", "active": True})
    if not person:
        raise HTTPException(400, "Choose an active administrator")
    password_hash = await asyncio.to_thread(hash_password, body.password)
    try:
        await db.auth_credentials.insert_one({"_id": "bootstrap", "person_id": body.person_id, "password_hash": password_hash})
    except DuplicateKeyError:
        raise HTTPException(409, "Administrator setup is already complete")
    return await new_session(body.person_id, password_hash)


@api.post("/auth/login")
async def auth_login(body: CredentialsIn, request: Request):
    now = time.monotonic()
    for key in list(login_attempts):
        login_attempts[key] = [attempt for attempt in login_attempts[key] if now - attempt < 60]
        if not login_attempts[key]:
            del login_attempts[key]
    client_ip = request.client.host if request.client else "unknown"
    attempts = login_attempts.setdefault(client_ip, [])
    if len(attempts) >= 20:
        raise HTTPException(429, "Too many sign-in attempts. Try again in a minute.")
    attempts.append(now)
    credential = await db.auth_credentials.find_one({"person_id": body.person_id})
    person = await db.people.find_one({"id": body.person_id, "active": True})
    if not credential or not person or not await asyncio.to_thread(verify_password, body.password, credential["password_hash"]):
        raise HTTPException(401, "Invalid profile or password")
    return await new_session(body.person_id, credential["password_hash"])


@api.get("/auth/me")
async def auth_me(actor: dict = Depends(get_actor)):
    return actor


@api.post("/auth/logout")
async def auth_logout(authorization: str = Header(...), actor: dict = Depends(get_actor)):
    await db.auth_sessions.delete_one({"_id": token_hash(authorization[7:])})
    return {"ok": True}


@api.put("/people/{pid}/password")
async def set_person_password(pid: str, body: PasswordIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    if not await db.people.find_one({"id": pid}):
        raise HTTPException(404, "Person not found")
    password_hash = await asyncio.to_thread(hash_password, body.password)
    await db.auth_credentials.update_one(
        {"person_id": pid}, {"$set": {"password_hash": password_hash}, "$setOnInsert": {"_id": pid}}, upsert=True
    )
    await db.auth_sessions.delete_many({"person_id": pid})
    return {"ok": True}


# ---------- people / sites / settings ----------
@api.get("/people")
async def list_people(actor: dict = Depends(get_actor)):
    return await db.people.find({}, {"_id": 0}).sort([("role", 1), ("name", 1)]).to_list(1000)


@api.post("/people")
async def create_person(body: PersonIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "is_sample": False, "created_at": now_iso()}
    await db.people.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/people/{pid}")
async def update_person(pid: str, body: PersonIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    if pid == actor["id"] and (body.role != "admin" or not body.active):
        others = await db.people.count_documents({"role": "admin", "active": True, "id": {"$ne": pid}})
        if others == 0:
            raise HTTPException(400, "At least one active Admin is required")
    res = await db.people.update_one({"id": pid}, {"$set": body.model_dump()})
    if not res.matched_count:
        raise HTTPException(404, "Person not found")
    return await db.people.find_one({"id": pid}, {"_id": 0})


@api.get("/sites")
async def list_sites(actor: dict = Depends(get_actor)):
    return await db.sites.find({}, {"_id": 0}).sort("display_order", 1).to_list(200)


@api.post("/sites")
async def create_site(body: SiteIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    if await db.sites.find_one({"code": body.code.upper()}):
        raise HTTPException(400, "Site code already used")
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "code": body.code.upper()}
    await db.sites.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/sites/{sid}")
async def update_site(sid: str, body: SiteIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    if await db.sites.find_one({"code": body.code.upper(), "id": {"$ne": sid}}):
        raise HTTPException(400, "Site code already used")
    res = await db.sites.update_one({"id": sid}, {"$set": {**body.model_dump(), "code": body.code.upper()}})
    if not res.matched_count:
        raise HTTPException(404, "Site not found")
    return await db.sites.find_one({"id": sid}, {"_id": 0})


@api.get("/settings")
async def read_settings(actor: dict = Depends(get_actor)):
    return await get_settings()


@api.put("/settings")
async def update_settings(body: SettingsIn, actor: dict = Depends(get_actor)):
    require(actor, "admin")
    await db.settings.update_one({"id": "global"}, {"$set": body.model_dump()})
    return await get_settings()


# ---------- availability ----------
@api.get("/availability")
async def get_availability(week: str, person_id: str, actor: dict = Depends(get_actor)):
    if person_id != actor["id"]:
        require(actor, "admin", "creator")
    dates = week_dates(parse_week(week))
    return await db.availability.find(
        {"person_id": person_id, "work_date": {"$gte": dates[0], "$lte": dates[-1]}}, {"_id": 0}
    ).to_list(100)


@api.put("/availability/week")
async def save_availability(body: AvailabilityWeekIn, actor: dict = Depends(get_actor)):
    if actor["role"] == "viewer":
        raise HTTPException(403, "Viewer accounts cannot edit availability")
    if body.person_id != actor["id"]:
        raise HTTPException(403, "You can only edit your own availability")
    monday = parse_week(body.week_start)
    dates = set(week_dates(monday))
    today = today_london().isoformat()
    state = "submitted" if body.submit else "draft"
    ts = now_iso()
    saved = 0
    for s in body.slots:
        if s.work_date not in dates:
            raise HTTPException(400, "Slot outside selected week")
        if s.work_date < today:
            continue
        key = {"person_id": body.person_id, "work_date": s.work_date, "period": s.period}
        if s.status is None:
            await db.availability.delete_one(key)
            continue
        await db.availability.update_one(
            key,
            {"$set": {"status": s.status, "note": s.note.strip()[:300], "state": state, "updated_at": ts,
                      "week_start": monday.isoformat(), "source_week": body.source_week,
                      **({"submitted_on": ts} if body.submit else {})},
             "$setOnInsert": {"id": str(uuid.uuid4())}},
            upsert=True,
        )
        saved += 1
    if body.submit:
        await db.availability.update_many(
            {"person_id": body.person_id, "work_date": {"$gte": max(today, min(dates)), "$lte": max(dates)}},
            {"$set": {"state": "submitted", "submitted_on": ts}},
        )
    return {"saved": saved, "state": state}


# ---------- week data / coverage ----------
async def load_week(monday: date):
    settings = await get_settings()
    all_dates = week_dates(monday)
    sites = await db.sites.find({}, {"_id": 0}).sort("display_order", 1).to_list(200)
    people = await db.people.find({}, {"_id": 0}).sort("name", 1).to_list(1000)
    avail = await db.availability.find({"work_date": {"$gte": all_dates[0], "$lte": all_dates[-1]}}, {"_id": 0}).to_list(10000)
    assigns = await db.assignments.find({"week_start": monday.isoformat()}, {"_id": 0}).to_list(10000)
    rota = await db.rota_weeks.find_one({"week_start": monday.isoformat()}, {"_id": 0})
    if not rota:
        rota = {"week_start": monday.isoformat(), "status": "draft", "version": 0, "published_on": None, "published_by": None}
    return settings, sites, people, avail, assigns, rota


def compute_coverage(monday, settings, sites, people, avail, assigns):
    dates = week_dates(monday, settings["show_weekends"])
    pmap = {p["id"]: p for p in people}
    av = {(a["person_id"], a["work_date"], a["period"]): a for a in avail}
    used_site_ids = {a["site_id"] for a in assigns}
    shown_sites = [s for s in sites if s["active"] or s["id"] in used_site_ids]
    cells, gaps, over = {}, [], []
    for s in shown_sites:
        for d in dates:
            for per in PERIODS:
                n = len([a for a in assigns if a["site_id"] == s["id"] and a["work_date"] == d and a["period"] == per])
                req = s["am_required" if per == "AM" else "pm_required"] if s["active"] else 0
                status = "gap" if n < req else ("over" if n > req else "covered")
                cell = {"site_id": s["id"], "work_date": d, "period": per, "assigned": n, "required": req, "status": status}
                cells[f"{s['id']}|{d}|{per}"] = cell
                if status == "gap":
                    gaps.append(cell)
                elif status == "over":
                    over.append(cell)
    shift_counts = {}
    for a in assigns:
        shift_counts[a["person_id"]] = shift_counts.get(a["person_id"], 0) + 1
    limited = [a for a in assigns if av.get((a["person_id"], a["work_date"], a["period"]), {}).get("status") == "limited"]
    assigned_keys = {(a["person_id"], a["work_date"], a["period"]) for a in assigns}
    unused = {}
    for (pid, d, per), a in av.items():
        p = pmap.get(pid)
        if not p or not p["active"] or d not in dates or a.get("state") != "submitted":
            continue
        if a["status"] in ("available", "limited") and (pid, d, per) not in assigned_keys:
            unused.setdefault(pid, []).append({"work_date": d, "period": per, "status": a["status"]})
    submitted_ids = {a["person_id"] for a in avail if a.get("state") == "submitted" and a["work_date"] in dates}
    unsubmitted = [p["id"] for p in people if p["active"] and p["role"] == "staff" and p["id"] not in submitted_ids]
    return {
        "dates": dates,
        "site_ids": [s["id"] for s in shown_sites],
        "cells": cells,
        "gaps": gaps,
        "over": over,
        "shift_counts": shift_counts,
        "limited_assignment_ids": [a["id"] for a in limited],
        "unused": [{"person_id": k, "slots": sorted(v, key=lambda x: (x["work_date"], x["period"]))} for k, v in unused.items()],
        "unsubmitted_person_ids": unsubmitted,
    }


@api.get("/planner/{week_start}")
async def planner(week_start: str, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    monday = parse_week(week_start)
    settings, sites, people, avail, assigns, rota = await load_week(monday)
    return {
        "week_start": monday.isoformat(),
        "rota": rota,
        "sites": sites,
        "people": people,
        "availability": avail,
        "assignments": assigns,
        "coverage": compute_coverage(monday, settings, sites, people, avail, assigns),
    }


@api.get("/overview/{week_start}")
async def overview(week_start: str, actor: dict = Depends(get_actor)):
    monday = parse_week(week_start)
    settings, sites, people, avail, assigns, rota = await load_week(monday)
    dates = week_dates(monday, settings["show_weekends"])
    mine = [a for a in avail if a["person_id"] == actor["id"] and a["work_date"] in dates]
    my_state = "none" if not mine else ("submitted" if all(a.get("state") == "submitted" for a in mine) else "draft")
    latest = await db.rota_versions.find_one({"week_start": monday.isoformat()}, {"_id": 0, "snapshot": 1, "version": 1}, sort=[("version", -1)])
    my_shifts = len([x for x in (latest or {}).get("snapshot", []) if x["person_id"] == actor["id"]]) if latest else 0
    out = {"week_start": monday.isoformat(), "rota": rota, "my_availability_state": my_state,
           "my_published_shifts": my_shifts, "has_published": bool(latest)}
    if actor["role"] in ("admin", "creator"):
        cov = compute_coverage(monday, settings, sites, people, avail, assigns)
        out.update({"gaps": len(cov["gaps"]), "over": len(cov["over"]), "unsubmitted": len(cov["unsubmitted_person_ids"]),
                    "assignments": len(assigns), "limited": len(cov["limited_assignment_ids"])})
    return out


# ---------- assignments ----------
async def ensure_editable(week_iso: str):
    rota = await db.rota_weeks.find_one({"week_start": week_iso})
    if rota and rota["status"] == "published":
        raise HTTPException(409, "This rota is published and locked. Switch it back to Draft to edit.")


async def validate_slot(person_id: str, site_id: str, work_date: str, period: str, confirm_limited: bool, exclude_id: Optional[str] = None):
    site = await db.sites.find_one({"id": site_id}, {"_id": 0})
    if not site or not site["active"]:
        raise HTTPException(400, "Site is inactive or missing")
    person = await db.people.find_one({"id": person_id}, {"_id": 0})
    if not person or not person["active"]:
        raise HTTPException(400, "Person is inactive or missing")
    av = await db.availability.find_one({"person_id": person_id, "work_date": work_date, "period": period}, {"_id": 0})
    if not av or av.get("state") != "submitted":
        raise HTTPException(400, f"{person['name']} has not submitted availability for this slot")
    if av["status"] == "unavailable":
        raise HTTPException(400, f"{person['name']} is unavailable for this slot")
    if av["status"] == "limited" and not confirm_limited:
        raise HTTPException(428, f"{person['name']} is Limited for this slot. Confirm to assign.")
    q = {"person_id": person_id, "work_date": work_date, "period": period}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    clash = await db.assignments.find_one(q, {"_id": 0})
    if clash:
        cs = await db.sites.find_one({"id": clash["site_id"]}, {"_id": 0, "name": 1})
        raise HTTPException(409, f"{person['name']} is already assigned at {cs['name'] if cs else 'another site'} for this period")
    return site, person


@api.post("/assignments")
async def create_assignment(body: AssignmentIn, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    d = parse_day(body.work_date)
    await check_visible_day(d)
    monday = (d - timedelta(days=d.weekday())).isoformat()
    await ensure_editable(monday)
    await validate_slot(body.person_id, body.site_id, body.work_date, body.period, body.confirm_limited)
    doc = {"id": str(uuid.uuid4()), "week_start": monday, **body.model_dump(exclude={"confirm_limited"}),
           "limited_confirmed": body.confirm_limited, "created_by": actor["name"], "updated_at": now_iso()}
    try:
        await db.assignments.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Already assigned for this period")
    doc.pop("_id", None)
    return doc


@api.patch("/assignments/{aid}")
async def move_assignment(aid: str, body: MoveIn, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    a = await db.assignments.find_one({"id": aid}, {"_id": 0})
    if not a:
        raise HTTPException(404, "Assignment not found")
    await ensure_editable(a["week_start"])
    wd = body.work_date or a["work_date"]
    per = body.period or a["period"]
    d = parse_day(wd)
    await check_visible_day(d)
    if (d - timedelta(days=d.weekday())).isoformat() != a["week_start"]:
        raise HTTPException(400, "Can only move within the same week")
    await validate_slot(a["person_id"], body.site_id, wd, per, body.confirm_limited, exclude_id=aid)
    await db.assignments.update_one({"id": aid}, {"$set": {"site_id": body.site_id, "work_date": wd, "period": per,
                                                           "updated_at": now_iso(), "created_by": actor["name"]}})
    return await db.assignments.find_one({"id": aid}, {"_id": 0})


@api.delete("/assignments/{aid}")
async def delete_assignment(aid: str, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    a = await db.assignments.find_one({"id": aid}, {"_id": 0})
    if not a:
        raise HTTPException(404, "Assignment not found")
    await ensure_editable(a["week_start"])
    await db.assignments.delete_one({"id": aid})
    return {"ok": True}


# ---------- publish ----------
def slot_label(work_date: str, period: str) -> str:
    d = date.fromisoformat(work_date)
    return f"{d.strftime('%a')} {d.strftime('%d/%m')} {period}"


def diff_snapshots(prev: list, cur: list) -> List[str]:
    pk = {(x["person_id"], x["work_date"], x["period"]): x for x in prev}
    ck = {(x["person_id"], x["work_date"], x["period"]): x for x in cur}
    changes = []
    for k, x in ck.items():
        if k not in pk:
            changes.append(f"Added: {x['person_name']} – {slot_label(x['work_date'], x['period'])} at {x['site_name']}")
        elif pk[k]["site_id"] != x["site_id"]:
            changes.append(f"Moved: {x['person_name']} – {slot_label(x['work_date'], x['period'])} from {pk[k]['site_name']} to {x['site_name']}")
    for k, x in pk.items():
        if k not in ck:
            changes.append(f"Removed: {x['person_name']} – {slot_label(x['work_date'], x['period'])} at {x['site_name']}")
    return sorted(changes)


@api.post("/rota/{week_start}/publish")
async def publish(week_start: str, body: PublishIn, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    monday = parse_week(week_start)
    wk = monday.isoformat()
    settings, sites, people, avail, assigns, rota = await load_week(monday)
    if rota["status"] == "published":
        raise HTTPException(409, "Already published")
    cov = compute_coverage(monday, settings, sites, people, avail, assigns)
    reason = body.gap_reason.strip()
    if cov["gaps"] and len(reason) < 3:
        raise HTTPException(400, "This rota has gaps. Enter a reason to publish anyway.")
    smap = {s["id"]: s for s in sites}
    pmap = {p["id"]: p for p in people}
    assigns = [a for a in assigns if a["work_date"] in cov["dates"]]
    snapshot = [{"work_date": a["work_date"], "period": a["period"], "site_id": a["site_id"],
                 "site_name": smap[a["site_id"]]["name"], "site_code": smap[a["site_id"]]["code"],
                 "site_colour": smap[a["site_id"]].get("colour"), "site_order": smap[a["site_id"]]["display_order"],
                 "person_id": a["person_id"], "person_name": pmap[a["person_id"]]["name"]} for a in assigns]
    prev = await db.rota_versions.find_one({"week_start": wk}, {"_id": 0}, sort=[("version", -1)])
    version = (prev["version"] if prev else 0) + 1
    ts = now_iso()
    vdoc = {"id": str(uuid.uuid4()), "week_start": wk, "version": version, "published_on": ts,
            "published_by": actor["name"], "published_by_id": actor["id"], "gap_reason": reason if cov["gaps"] else "",
            "gaps_count": len(cov["gaps"]), "limited_count": len(cov["limited_assignment_ids"]),
            "unsubmitted_count": len(cov["unsubmitted_person_ids"]), "assignment_count": len(assigns),
            "changes": diff_snapshots(prev["snapshot"], snapshot) if prev else [],
            "snapshot": snapshot, "settings": {k: settings[k] for k in ("am_start", "am_end", "pm_start", "pm_end", "show_weekends")}}
    await db.rota_versions.insert_one(vdoc)
    await db.rota_weeks.update_one({"week_start": wk}, {"$set": {"status": "published", "version": version,
                                                                 "published_on": ts, "published_by": actor["name"]}}, upsert=True)
    return await db.rota_weeks.find_one({"week_start": wk}, {"_id": 0})


@api.post("/rota/{week_start}/unpublish")
async def unpublish(week_start: str, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    wk = parse_week(week_start).isoformat()
    res = await db.rota_weeks.update_one({"week_start": wk, "status": "published"},
                                         {"$set": {"status": "draft", "unpublished_on": now_iso(), "unpublished_by": actor["name"]}})
    if not res.matched_count:
        raise HTTPException(409, "Rota is not published")
    return await db.rota_weeks.find_one({"week_start": wk}, {"_id": 0})


@api.get("/rota/{week_start}/versions")
async def versions(week_start: str, actor: dict = Depends(get_actor)):
    require(actor, "admin", "creator")
    wk = parse_week(week_start).isoformat()
    return await db.rota_versions.find({"week_start": wk}, {"_id": 0, "snapshot": 0}).sort("version", -1).to_list(200)


async def latest_published(week_start: str):
    wk = parse_week(week_start).isoformat()
    rota = await db.rota_weeks.find_one({"week_start": wk}, {"_id": 0})
    v = await db.rota_versions.find_one({"week_start": wk}, {"_id": 0}, sort=[("version", -1)])
    return wk, rota, v


@api.get("/rota/{week_start}/published")
async def published_rota(week_start: str, actor: dict = Depends(get_actor)):
    wk, rota, v = await latest_published(week_start)
    if not v:
        return {"week_start": wk, "published": False, "status": (rota or {}).get("status", "draft")}
    assignments = v["snapshot"]
    changes = v["changes"]
    if actor["role"] == "viewer":
        assignments = [assignment for assignment in assignments if assignment["person_id"] == actor["id"]]
        changes = []
    return {"week_start": wk, "published": True, "status": rota["status"], "version": v["version"],
            "published_on": v["published_on"], "published_by": v["published_by"], "changes": changes,
            "assignments": assignments, "settings": v["settings"]}


async def export_data(week_start: str):
    wk, rota, v = await latest_published(week_start)
    if not v:
        raise HTTPException(404, "No published rota for this week")
    monday = date.fromisoformat(wk)
    dates = week_dates(monday, v["settings"]["show_weekends"])
    sites = {}
    for x in v["snapshot"]:
        sites[x["site_id"]] = (x["site_order"], x["site_name"], x["site_code"])
    for s in await db.sites.find({"active": True}, {"_id": 0}).to_list(200):
        sites.setdefault(s["id"], (s["display_order"], s["name"], s["code"]))
    ordered = sorted(sites.items(), key=lambda kv: kv[1][0])
    return wk, v, dates, ordered


@api.get("/rota/{week_start}/export.xlsx")
async def export_xlsx(week_start: str, actor: dict = Depends(get_actor)):
    if actor["role"] == "viewer":
        raise HTTPException(403, "Viewer accounts cannot export the full rota")
    wk, v, dates, sites = await export_data(week_start)
    data = build_xlsx(wk, v, dates, sites)
    return StreamingResponse(io.BytesIO(data), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": f'attachment; filename="rota-{wk}-v{v["version"]}.xlsx"'})


@api.get("/rota/{week_start}/export.pdf")
async def export_pdf(week_start: str, actor: dict = Depends(get_actor)):
    if actor["role"] == "viewer":
        raise HTTPException(403, "Viewer accounts cannot export the full rota")
    wk, v, dates, sites = await export_data(week_start)
    data = build_pdf(wk, v, dates, sites)
    return StreamingResponse(io.BytesIO(data), media_type="application/pdf",
                             headers={"Content-Disposition": f'attachment; filename="rota-{wk}-v{v["version"]}.pdf"'})


@api.get("/")
async def root():
    return {"message": "Shift Planner API"}


# ---------- seed ----------
SEED_SITES = [("Trinity Point", "TP", "#0f766e"), ("Whittingham Road", "WR", "#2563eb"),
              ("Coombs Wood", "CW", "#b45309"), ("Shenstone", "SH", "#7c3aed")]
SEED_PEOPLE = [
    ("Richard Johnson", "richardjohnson@halesowen.ac.uk", "admin", False),
    ("Sample Creator – Sarah Jenkins", "sample.creator1@example.com", "creator", True),
    ("Sample Creator – Marcus Vance", "sample.creator2@example.com", "creator", True),
    ("Sample Staff – David Patel", "sample.staff1@example.com", "staff", True),
    ("Sample Staff – Chloe Evans", "sample.staff2@example.com", "staff", True),
    ("Sample Staff – Liam Wright", "sample.staff3@example.com", "staff", True),
    ("Sample Staff – Aisha Khan", "sample.staff4@example.com", "staff", True),
    ("Sample Staff – James Miller", "sample.staff5@example.com", "staff", True),
    ("Sample Staff – Emma Taylor", "sample.staff6@example.com", "staff", True),
    ("Sample Staff – Oliver Scott", "sample.staff7@example.com", "staff", True),
    ("Sample Staff – Sophie Green", "sample.staff8@example.com", "staff", True),
]
DEFAULT_LOCAL_ACCOUNTS = [
    ("staff-planner-default-admin", "Admin", "admin"),
    ("staff-planner-default-viewer", "Viewer", "viewer"),
]


async def ensure_local_default_accounts():
    for account_id, name, role in DEFAULT_LOCAL_ACCOUNTS:
        existing = await db.people.find_one({"default_account": role}, {"_id": 0})
        if not existing and role == "admin":
            existing = await db.people.find_one(
                {"name": "Richard Johnson", "email": "richardjohnson@halesowen.ac.uk", "role": "admin"},
                {"_id": 0},
            )
            if existing:
                await db.people.update_one(
                    {"id": existing["id"]},
                    {"$set": {"name": name, "email": "", "default_account": role}},
                )
                continue
        if not existing:
            await db.people.insert_one({
                "id": account_id, "name": name, "email": "", "role": role, "staff_ref": "",
                "default_site_id": None, "active": True, "can_work_reception": False, "notes": "",
                "is_sample": False, "default_account": role, "created_at": now_iso(),
            })


async def seed():
    if not await db.settings.find_one({"id": "global"}):
        await db.settings.insert_one({"id": "global", "am_start": "08:30", "am_end": "12:30",
                                      "pm_start": "12:30", "pm_end": "17:00", "show_weekends": True})
    if await db.sites.count_documents({}) == 0:
        await db.sites.insert_many([{"id": str(uuid.uuid4()), "name": n, "code": c, "active": True, "display_order": i + 1,
                                     "am_required": 1, "pm_required": 1, "colour": col} for i, (n, c, col) in enumerate(SEED_SITES)])
    if await db.people.count_documents({}) == 0:
        sites = await db.sites.find({}, {"_id": 0}).sort("display_order", 1).to_list(10)
        docs = []
        seed_people = [person for person in SEED_PEOPLE if not (embedded_store and person[2] == "admin")]
        for i, (name, email, role, sample) in enumerate(seed_people):
            docs.append({"id": str(uuid.uuid4()), "name": name, "email": email, "role": role, "staff_ref": "",
                         "default_site_id": sites[i % len(sites)]["id"] if role == "staff" else None, "active": True,
                         "can_work_reception": i % 2 == 0, "notes": "", "is_sample": sample, "created_at": now_iso()})
        await db.people.insert_many(docs)
        # sample submitted availability for this week and next for sample staff
        monday = today_london() - timedelta(days=today_london().weekday())
        statuses = ["available", "available", "limited", "available", "unavailable", "available"]
        ts = now_iso()
        rows = []
        for w in (0, 1):
            wm = monday + timedelta(weeks=w)
            for pi, p in enumerate([d for d in docs if d["role"] == "staff"]):
                if w == 1 and pi in (6, 7):
                    continue
                for di, d in enumerate(week_dates(wm)):
                    for k, per in enumerate(PERIODS):
                        st = statuses[(pi + di * 2 + k) % len(statuses)]
                        rows.append({"id": str(uuid.uuid4()), "person_id": p["id"], "work_date": d, "period": per,
                                     "status": st, "note": ("Can only stay until 11:30" if per == "AM" else "Must leave by 15:30") if st == "limited" else "",
                                     "state": "submitted", "submitted_on": ts, "updated_at": ts,
                                     "week_start": wm.isoformat(), "source_week": None})
        await db.availability.insert_many(rows)
    if embedded_store:
        await ensure_local_default_accounts()


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True,
                   allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','), allow_methods=["*"], allow_headers=["*"])
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


if embedded_store:
    @app.middleware("http")
    async def persist_embedded_store(request, call_next):
        response = await call_next(request)
        if request.method not in ("GET", "HEAD", "OPTIONS") and response.status_code < 400:
            await embedded_store.save()
        return response


@app.on_event("startup")
async def startup():
    if embedded_store:
        await embedded_store.load()
    await seed()
    if embedded_store:
        await embedded_store.save()
    app.state.index_task = asyncio.create_task(ensure_indexes())


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    if embedded_store:
        await embedded_store.save()
    client.close()
