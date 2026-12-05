# Shift Planner / Staff rota API regression tests
import io
import os
import secrets
import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"
WEEK = "2026-12-07"  # next week (seeded submitted availability)
DAY = "2026-12-08"   # Tue


TOKENS = {}
TEST_PASSWORD = secrets.token_urlsafe(24)


def H(pid):
    return {"Authorization": f"Bearer {TOKENS[pid]}"}


def provision(pid, admin):
    response = requests.put(f"{API}/people/{pid}/password", headers=H(admin), json={"password": TEST_PASSWORD})
    assert response.status_code == 200, response.text
    response = requests.post(f"{API}/auth/login", json={"person_id": pid, "password": TEST_PASSWORD})
    assert response.status_code == 200, response.text
    TOKENS[pid] = response.json()["token"]


@pytest.fixture(scope="module")
def ctx():
    if not BASE_URL or os.environ.get("STAFF_PLANNER_TEST_RESET_PASSWORDS") != "1":
        pytest.skip("Set REACT_APP_BACKEND_URL and STAFF_PLANNER_TEST_RESET_PASSWORDS=1 for an isolated test deployment")
    admin_password = os.environ.get("STAFF_PLANNER_TEST_ADMIN_PASSWORD")
    if not admin_password:
        pytest.skip("Set STAFF_PLANNER_TEST_ADMIN_PASSWORD for the isolated test administrator")
    profiles = requests.get(f"{API}/auth/profiles").json()
    admin = next(p for p in profiles["profiles"] if p["role"] == "admin")["id"]
    endpoint = "setup" if profiles["setup_required"] else "login"
    response = requests.post(f"{API}/auth/{endpoint}", json={"person_id": admin, "password": admin_password})
    assert response.status_code == 200, response.text
    TOKENS[admin] = response.json()["token"]
    people = requests.get(f"{API}/people", headers=H(admin)).json()
    sites = requests.get(f"{API}/sites", headers=H(admin)).json()
    c = {
        "admin": next(p for p in people if p["role"] == "admin" and p["active"])["id"],
        "creator": next(p for p in people if p["role"] == "creator" and p["active"])["id"],
        "people": {p["name"].split("– ")[-1]: p["id"] for p in people},
        "sites": {s["code"]: s["id"] for s in sites},
        "created_people": [], "created_sites": [], "assign_ids": [],
    }
    viewer = requests.post(f"{API}/people", headers=H(c["admin"]), json={"name": "TEST_Viewer", "role": "viewer"})
    assert viewer.status_code == 200
    c["viewer"] = viewer.json()["id"]
    c["created_people"].append(c["viewer"])
    provision(c["viewer"], admin)
    provision(c["creator"], admin)
    provision(c["people"]["Aisha Khan"], admin)
    yield c
    # cleanup only what we created
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    for aid in c["assign_ids"]:
        db.assignments.delete_one({"id": aid})
    for pid in c["created_people"]:
        db.availability.delete_many({"person_id": pid})
        db.auth_credentials.delete_many({"person_id": pid})
        db.auth_sessions.delete_many({"person_id": pid})
        db.people.delete_one({"id": pid})
    for sid in c["created_sites"]:
        db.sites.delete_one({"id": sid})
    db.rota_weeks.delete_one({"week_start": WEEK})
    db.rota_versions.delete_many({"week_start": WEEK})
    requests.put(f"{API}/settings", headers=H(c["admin"]), json={
        "am_start": "08:30", "am_end": "12:30", "pm_start": "12:30", "pm_end": "17:00", "show_weekends": True})


# --- auth / roles
class TestRotaFlow:  # single class so xdist loadscope keeps shared state on one worker
    def test_people_roles(self, ctx):
        roles = {p["role"] for p in requests.get(f"{API}/people", headers=H(ctx["admin"])).json()}
        assert roles == {"admin", "creator", "staff", "viewer"}

    def test_no_header_401(self, ctx):
        assert requests.get(f"{API}/planner/{WEEK}").status_code == 401

    def test_staff_planner_403(self, ctx):
        r = requests.get(f"{API}/planner/{WEEK}", headers=H(ctx["people"]["Aisha Khan"]))
        assert r.status_code == 403

    def test_staff_cannot_create_person(self, ctx):
        r = requests.post(f"{API}/people", headers=H(ctx["people"]["Aisha Khan"]), json={"name": "TEST_x"})
        assert r.status_code == 403

    def test_viewer_is_read_only_and_limited_to_own_data(self, ctx):
        viewer = ctx["viewer"]
        own = requests.get(f"{API}/availability", headers=H(viewer),
                           params={"week": WEEK, "person_id": viewer})
        assert own.status_code == 200
        other = requests.get(f"{API}/availability", headers=H(viewer),
                             params={"week": WEEK, "person_id": ctx["people"]["Aisha Khan"]})
        assert other.status_code == 403
        save = requests.put(f"{API}/availability/week", headers=H(viewer),
                            json={"person_id": viewer, "week_start": WEEK, "slots": []})
        assert save.status_code == 403
        assert requests.get(f"{API}/planner/{WEEK}", headers=H(viewer)).status_code == 403
        published = requests.get(f"{API}/rota/{WEEK}/published", headers=H(viewer)).json()
        if published.get("published"):
            assert all(a["person_id"] == viewer for a in published["assignments"])
        assert requests.get(f"{API}/rota/{WEEK}/export.xlsx", headers=H(viewer)).status_code == 403


# --- admin people/sites/settings
    # admin people/sites/settings
    def test_create_edit_person(self, ctx):
        r = requests.post(f"{API}/people", headers=H(ctx["admin"]), json={"name": "TEST_Staff One", "role": "staff"})
        assert r.status_code == 200
        p = r.json(); ctx["created_people"].append(p["id"]); ctx["test_staff"] = p["id"]
        provision(p["id"], ctx["admin"])
        body = {**{k: p[k] for k in ("name", "email", "role", "staff_ref", "default_site_id", "active", "can_work_reception", "notes")},
                "can_work_reception": True, "default_site_id": ctx["sites"]["TP"]}
        r = requests.put(f"{API}/people/{p['id']}", headers=H(ctx["admin"]), json=body)
        assert r.status_code == 200 and r.json()["can_work_reception"] is True
        got = [x for x in requests.get(f"{API}/people", headers=H(ctx["admin"])).json() if x["id"] == p["id"]][0]
        assert got["default_site_id"] == ctx["sites"]["TP"]

    def test_create_edit_site(self, ctx):
        r = requests.post(f"{API}/sites", headers=H(ctx["admin"]),
                          json={"name": "TEST_Site", "code": "tsx", "display_order": 99, "am_required": 2, "pm_required": 0})
        assert r.status_code == 200 and r.json()["code"] == "TSX"
        sid = r.json()["id"]; ctx["created_sites"].append(sid)
        dup = requests.post(f"{API}/sites", headers=H(ctx["admin"]), json={"name": "TEST_dup", "code": "TSX"})
        assert dup.status_code == 400
        r = requests.put(f"{API}/sites/{sid}", headers=H(ctx["admin"]),
                         json={"name": "TEST_Site2", "code": "TSX", "display_order": 99, "am_required": 3, "pm_required": 1, "active": False})
        assert r.status_code == 200 and r.json()["am_required"] == 3 and r.json()["active"] is False

    def test_settings_update_and_restore(self, ctx):
        r = requests.put(f"{API}/settings", headers=H(ctx["admin"]), json={
            "am_start": "09:00", "am_end": "12:30", "pm_start": "12:30", "pm_end": "17:00", "show_weekends": False})
        assert r.status_code == 200 and r.json()["show_weekends"] is False
        pl = requests.get(f"{API}/planner/{WEEK}", headers=H(ctx["creator"])).json()
        assert len(pl["coverage"]["dates"]) == 5
        r = requests.put(f"{API}/settings", headers=H(ctx["admin"]), json={
            "am_start": "08:30", "am_end": "12:30", "pm_start": "12:30", "pm_end": "17:00", "show_weekends": True})
        assert r.json()["am_start"] == "08:30" and r.json()["show_weekends"] is True


# --- availability
    # staff availability
    def test_save_draft_submit(self, ctx):
        pid = ctx["test_staff"]
        slots = [{"work_date": DAY, "period": "AM", "status": "available", "note": "TEST"},
                 {"work_date": DAY, "period": "PM", "status": "limited", "note": "late"}]
        r = requests.put(f"{API}/availability/week", headers=H(pid), json={"person_id": pid, "week_start": WEEK, "slots": slots})
        assert r.status_code == 200 and r.json()["state"] == "draft"
        r = requests.put(f"{API}/availability/week", headers=H(pid), json={"person_id": pid, "week_start": WEEK, "slots": slots, "submit": True})
        assert r.json()["state"] == "submitted"
        got = requests.get(f"{API}/availability", headers=H(pid), params={"week": WEEK, "person_id": pid}).json()
        assert {(g["period"], g["status"], g["state"]) for g in got} == {("AM", "available", "submitted"), ("PM", "limited", "submitted")}

    def test_past_dates_ignored(self, ctx):
        pid = ctx["test_staff"]
        r = requests.put(f"{API}/availability/week", headers=H(pid), json={"person_id": pid, "week_start": "2026-11-30",
                         "slots": [{"work_date": "2026-11-30", "period": "AM", "status": "available"}]})
        assert r.status_code == 200 and r.json()["saved"] == 0

    def test_other_person_403(self, ctx):
        r = requests.put(f"{API}/availability/week", headers=H(ctx["test_staff"]),
                         json={"person_id": ctx["people"]["Aisha Khan"], "week_start": WEEK, "slots": []})
        assert r.status_code == 403

    def test_staff_read_other_403(self, ctx):
        r = requests.get(f"{API}/availability", headers=H(ctx["test_staff"]),
                         params={"week": WEEK, "person_id": ctx["people"]["Aisha Khan"]})
        assert r.status_code == 403


# --- assignments, coverage, publish, export
    # planner, coverage, publish, export
    def _assign(self, ctx, who, site, period="AM", confirm=False):
        return requests.post(f"{API}/assignments", headers=H(ctx["creator"]), json={
            "work_date": DAY, "period": period, "site_id": ctx["sites"][site], "person_id": ctx["people"][who], "confirm_limited": confirm})

    def test_assign_and_coverage(self, ctx):
        r = self._assign(ctx, "Aisha Khan", "TP")
        assert r.status_code == 200, r.text
        ctx["assign_ids"].append(r.json()["id"]); ctx["aisha"] = r.json()["id"]
        cell = requests.get(f"{API}/planner/{WEEK}", headers=H(ctx["creator"])).json()["coverage"]["cells"][f"{ctx['sites']['TP']}|{DAY}|AM"]
        assert cell["assigned"] == 1 and cell["required"] == 1 and cell["status"] == "covered"

    def test_double_booking_409(self, ctx):
        r = self._assign(ctx, "Aisha Khan", "WR")
        assert r.status_code == 409 and "Trinity Point" in r.json()["detail"]

    def test_unavailable_400(self, ctx):
        assert self._assign(ctx, "Liam Wright", "WR").status_code == 400

    def test_unsubmitted_400(self, ctx):
        pl = requests.get(f"{API}/planner/{WEEK}", headers=H(ctx["creator"])).json()
        uns = [u for u in pl["coverage"]["unsubmitted_person_ids"] if u not in ctx["created_people"]]
        assert uns, "expected unsubmitted staff in seed"
        r = requests.post(f"{API}/assignments", headers=H(ctx["creator"]), json={
            "work_date": DAY, "period": "AM", "site_id": ctx["sites"]["WR"], "person_id": uns[0]})
        assert r.status_code == 400

    def test_limited_requires_confirm(self, ctx):
        assert self._assign(ctx, "David Patel", "SH").status_code == 428
        r = self._assign(ctx, "David Patel", "SH", confirm=True)
        assert r.status_code == 200 and r.json()["limited_confirmed"] is True
        ctx["assign_ids"].append(r.json()["id"])

    def test_move(self, ctx):
        r = requests.patch(f"{API}/assignments/{ctx['aisha']}", headers=H(ctx["creator"]), json={"site_id": ctx["sites"]["WR"]})
        assert r.status_code == 200 and r.json()["site_id"] == ctx["sites"]["WR"]

    def test_overview_matches(self, ctx):
        pl = requests.get(f"{API}/planner/{WEEK}", headers=H(ctx["creator"])).json()
        ov = requests.get(f"{API}/overview/{WEEK}", headers=H(ctx["creator"])).json()
        assert ov["gaps"] == len(pl["coverage"]["gaps"]) and ov["assignments"] == len(pl["assignments"]) == 2
        assert ov["limited"] == 1

    def test_publish_flow(self, ctx):
        c = H(ctx["creator"])
        assert requests.post(f"{API}/rota/{WEEK}/publish", headers=c, json={}).status_code == 400
        r = requests.post(f"{API}/rota/{WEEK}/publish", headers=c, json={"gap_reason": "TEST short staffed"})
        assert r.status_code == 200 and r.json()["status"] == "published" and r.json()["version"] == 1
        assert self._assign(ctx, "James Miller", "CW").status_code == 409
        # staff view
        pub = requests.get(f"{API}/rota/{WEEK}/published", headers=H(ctx["people"]["Aisha Khan"])).json()
        assert pub["published"] and pub["version"] == 1 and len(pub["assignments"]) == 2
        # exports
        x = requests.get(f"{API}/rota/{WEEK}/export.xlsx", headers=H(ctx["people"]["Aisha Khan"]))
        assert x.status_code == 200 and x.content[:2] == b"PK"
        from openpyxl import load_workbook
        load_workbook(io.BytesIO(x.content))
        p = requests.get(f"{API}/rota/{WEEK}/export.pdf", headers=c)
        assert p.status_code == 200 and p.content[:4] == b"%PDF"
        # unpublish, change, republish
        assert requests.post(f"{API}/rota/{WEEK}/unpublish", headers=c).json()["status"] == "draft"
        assert requests.delete(f"{API}/assignments/{ctx['aisha']}", headers=c).status_code == 200
        r = self._assign(ctx, "James Miller", "CW")
        assert r.status_code == 200; ctx["assign_ids"].append(r.json()["id"])
        r = requests.post(f"{API}/rota/{WEEK}/publish", headers=c, json={"gap_reason": "TEST again"})
        assert r.json()["version"] == 2
        vs = requests.get(f"{API}/rota/{WEEK}/versions", headers=c).json()
        assert [v["version"] for v in vs] == [2, 1]
        ch = " | ".join(vs[0]["changes"])
        assert "Removed: Sample Staff – Aisha Khan" in ch and "Added: Sample Staff – James Miller" in ch
        assert vs[0]["published_by"]

    def test_export_unpublished_week_404(self, ctx):
        r = requests.get(f"{API}/rota/2027-03-01/export.xlsx", headers=H(ctx["creator"]))
        assert r.status_code == 404
