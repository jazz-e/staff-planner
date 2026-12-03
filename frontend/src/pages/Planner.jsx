import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Lock, Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { CoverageChip, RotaStatusPill, SiteBadge } from "@/components/Status";
import { AssignDrawer } from "@/components/AssignDrawer";
import { fmtDay, fmtDM, periodTimes, todayISO } from "@/lib/week";
import { cn } from "@/lib/utils";

export const usePlanner = (week) => {
  const [data, setData] = useState(null);
  const load = useCallback(() => api.get(`/planner/${week}`).then((r) => setData(r.data)), [week]);
  useEffect(() => {
    load();
  }, [load]);
  return [data, load];
};

const shortName = (n) => n.replace(/^Sample (Staff|Creator) – /, "");

const Cell = ({ cell, names, dim, onOpen }) => (
  <td className="border-l p-1 align-top">
    <button
      onClick={onOpen}
      data-testid={`cell-${cell.site_id}-${cell.work_date}-${cell.period}`}
      className={cn("flex min-h-[72px] w-full flex-col gap-1 rounded-md p-2 text-left transition-colors hover:bg-slate-100", dim && "opacity-30")}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm font-semibold tnum">{cell.assigned} / {cell.required}</span>
        <CoverageChip status={cell.status} />
      </div>
      {names.map((n) => <span key={n} className="truncate rounded bg-teal-50 px-1.5 py-0.5 text-xs text-teal-900">{shortName(n)}</span>)}
      {!names.length && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Plus className="h-3 w-3" />Assign</span>}
    </button>
  </td>
);

const Filters = ({ f, setF, data }) => (
  <div className="mb-4 flex flex-wrap gap-2" data-testid="planner-filters">
    <Select value={f.site} onValueChange={(v) => setF({ ...f, site: v })}>
      <SelectTrigger className="h-11 w-48" data-testid="filter-site"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All sites</SelectItem>
        {data.sites.filter((s) => data.coverage.site_ids.includes(s.id)).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
      </SelectContent>
    </Select>
    <Select value={f.period} onValueChange={(v) => setF({ ...f, period: v })}>
      <SelectTrigger className="h-11 w-36" data-testid="filter-period"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">AM and PM</SelectItem>
        <SelectItem value="AM">AM only</SelectItem>
        <SelectItem value="PM">PM only</SelectItem>
      </SelectContent>
    </Select>
    <Select value={f.staff} onValueChange={(v) => setF({ ...f, staff: v })}>
      <SelectTrigger className="h-11 w-56" data-testid="filter-staff"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All staff</SelectItem>
        {data.people.filter((p) => p.role === "staff" || data.coverage.shift_counts[p.id]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.active ? "" : " (inactive)"}</SelectItem>)}
      </SelectContent>
    </Select>
    <div className="relative">
      <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden />
      <Input className="h-11 w-56 pl-9" placeholder="Search name" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} data-testid="filter-search" />
    </div>
  </div>
);

export default function Planner() {
  const { week, settings } = useSession();
  const [data, load] = usePlanner(week);
  const [cell, setCell] = useState(null);
  const [f, setF] = useState({ site: "all", period: "all", staff: "all", q: "" });
  if (!data) return null;
  const locked = data.rota.status === "published";
  const pmap = Object.fromEntries(data.people.map((p) => [p.id, p]));
  const sites = data.sites.filter((s) => data.coverage.site_ids.includes(s.id) && (f.site === "all" || f.site === s.id));
  const periods = f.period === "all" ? ["AM", "PM"] : [f.period];
  const filtering = f.staff !== "all" || f.q.trim();
  const matches = (pid) => (f.staff === "all" || f.staff === pid) && (!f.q.trim() || pmap[pid]?.name.toLowerCase().includes(f.q.trim().toLowerCase()));
  const today = todayISO();

  return (
    <div>
      <PageHeader title="Weekly Planner" subtitle={`${data.coverage.gaps.length} gaps · ${data.coverage.over.length} over · ${data.assignments.length} assignments`}>
        <RotaStatusPill rota={data.rota} />
      </PageHeader>
      {locked && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900" data-testid="planner-locked-banner">
          <Lock className="h-4 w-4" aria-hidden /> Published v{data.rota.version} is locked. <Link to="/publish" className="font-medium underline">Switch back to Draft</Link> to make changes.
        </div>
      )}
      <Filters f={f} setF={setF} data={data} />
      <div className="max-h-[70vh] overflow-auto rounded-lg border bg-white" data-testid="planner-grid">
        <table className="w-full min-w-[1000px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-slate-100">
            <tr>
              <th className="sticky left-0 z-20 w-48 bg-slate-100 p-3 text-left font-medium text-slate-600">Site / Period</th>
              {data.coverage.dates.map((d) => (
                <th key={d} className={cn("border-l p-3 text-left font-medium tnum", d === today ? "text-teal-800" : "text-slate-600")}>{fmtDay(d)} {fmtDM(d)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sites.flatMap((s) => periods.map((p) => (
              <tr key={s.id + p} className={cn("border-t", p === "AM" && "border-t-slate-300")}>
                <th className="sticky left-0 z-[5] bg-white p-3 text-left align-top font-medium">
                  <div className="flex items-center gap-2"><SiteBadge site={s} /><span className="truncate">{s.name}</span></div>
                  <div className="mt-1 text-xs font-normal text-slate-500 tnum">{p} · {periodTimes(settings, p)}{!s.active && " · inactive"}</div>
                </th>
                {data.coverage.dates.map((d) => {
                  const c = data.coverage.cells[`${s.id}|${d}|${p}`];
                  const here = data.assignments.filter((a) => a.site_id === s.id && a.work_date === d && a.period === p);
                  return <Cell key={d} cell={c} names={here.map((a) => pmap[a.person_id]?.name || "")} dim={filtering && !here.some((a) => matches(a.person_id))} onOpen={() => setCell(c)} />;
                })}
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <AssignDrawer cell={cell} data={data} locked={locked} onClose={() => setCell(null)} onChanged={load} />
    </div>
  );
}
