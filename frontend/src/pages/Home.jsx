import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CalendarCheck, CalendarRange, ClipboardCheck, Info, LayoutGrid, Settings, Users } from "lucide-react";
import { api } from "@/lib/api";
import { isManager, useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { RotaStatusPill } from "@/components/Status";
import { fmtDate, fmtDateTime } from "@/lib/week";

const Alert = ({ tone, children, testid }) => (
  <div
    data-testid={testid}
    className={`flex items-start gap-3 rounded-lg border p-4 text-sm ${tone === "red" ? "border-red-200 bg-red-50 text-red-900" : tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-sky-200 bg-sky-50 text-sky-900"}`}
  >
    {tone === "sky" ? <Info className="h-5 w-5 shrink-0" aria-hidden /> : <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />}
    <div>{children}</div>
  </div>
);

const ActionCard = ({ to, Icon, title, text, id }) => (
  <Link to={to} data-testid={`action-card-${id}`} className="group flex flex-col justify-between rounded-lg border bg-white p-5 transition-colors hover:border-teal-600">
    <Icon className="h-6 w-6 text-teal-700" aria-hidden />
    <div className="mt-6">
      <div className="flex items-center gap-2 font-semibold">{title}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></div>
      <p className="mt-1 text-sm text-slate-600">{text}</p>
    </div>
  </Link>
);

const buildAlerts = (o, mgr, readOnly) => {
  const a = [];
  if (!readOnly && o.my_availability_state !== "submitted")
    a.push(["amber", o.my_availability_state === "draft" ? "Your availability for this week is saved as a draft but not submitted." : "You haven't entered availability for this week.", "alert-my-availability"]);
  if (mgr) {
    if (o.gaps) a.push(["red", `${o.gaps} coverage gap${o.gaps > 1 ? "s" : ""} in this week's rota.`, "alert-gaps"]);
    if (o.unsubmitted) a.push(["amber", `${o.unsubmitted} staff member${o.unsubmitted > 1 ? "s have" : " has"} not submitted availability.`, "alert-unsubmitted"]);
    if (o.rota.status !== "published") a.push(["sky", "This week's rota is not published yet.", "alert-unpublished"]);
  }
  return a;
};

export default function HomePage() {
  const { person, week } = useSession();
  const [o, setO] = useState(null);
  const mgr = isManager(person);
  const readOnly = person.role === "viewer";
  useEffect(() => {
    api.get(`/overview/${week}`).then((r) => setO(r.data));
  }, [week, person.id]);

  return (
    <div>
      <PageHeader title={`Hello, ${person.name.replace(/^Sample (Staff|Creator) – /, "")}`} subtitle={`Week commencing ${fmtDate(week)}`}>
        {o && <RotaStatusPill rota={o.rota} />}
      </PageHeader>
      {o && (
        <div className="space-y-8">
          {o.rota.status === "published" && (
            <p className="text-sm text-slate-600" data-testid="home-published-info">Published by {o.rota.published_by} on {fmtDateTime(o.rota.published_on)}</p>
          )}
          <div className="space-y-2" data-testid="home-alerts">
            {buildAlerts(o, mgr, readOnly).map(([tone, text, id]) => <Alert key={id} tone={tone} testid={id}>{text}</Alert>)}
          </div>
          {mgr && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[["Gaps", o.gaps], ["Over-staffed", o.over], ["Assignments", o.assignments], ["Not submitted", o.unsubmitted]].map(([l, v]) => (
                <div key={l} className="rounded-lg border bg-white p-4" data-testid={`home-stat-${l.toLowerCase().replace(/\s/g, "-")}`}>
                  <div className="text-xs font-medium text-slate-500">{l}</div>
                  <div className="mt-1 text-3xl font-semibold tnum">{v}</div>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <ActionCard id="availability" to="/availability" Icon={CalendarCheck} title={readOnly ? "View availability" : "Submit availability"} text={readOnly ? "Review your availability for the week." : "Set your AM and PM availability for the week."} />
            <ActionCard id="rota" to="/rota" Icon={CalendarRange} title="View my rota" text={o.has_published ? `${o.my_published_shifts} shift(s) for you this week.` : "Not published yet."} />
            {mgr && <ActionCard id="planner" to="/planner" Icon={LayoutGrid} title="Open planner" text="Assign staff to sites for each AM and PM slot." />}
            {mgr && <ActionCard id="coverage" to="/coverage" Icon={Users} title="Coverage dashboard" text="Gaps, over-staffing and unused available staff." />}
            {mgr && <ActionCard id="publish" to="/publish" Icon={ClipboardCheck} title="Publish & review" text="Check issues, publish and export the rota." />}
            {person.role === "admin" && <ActionCard id="admin" to="/admin" Icon={Settings} title="Administration" text="Sites, staff, roles and AM/PM settings." />}
          </div>
        </div>
      )}
    </div>
  );
}
