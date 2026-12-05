import { useEffect, useState } from "react";
import { CalendarX2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { RotaStatusPill, SiteBadge } from "@/components/Status";
import { ExportButtons } from "@/components/ExportButtons";
import { fmtDate, fmtDateTime, fmtDay, fmtDayLong, fmtDM, periodTimes, weekDates } from "@/lib/week";

const MyShifts = ({ data, personId }) => {
  const mine = data.assignments.filter((a) => a.person_id === personId).sort((a, b) => (a.work_date + a.period).localeCompare(b.work_date + b.period));
  if (!mine.length) return <p className="rounded-lg border bg-white p-6 text-slate-600" data-testid="my-shifts-empty">You have no shifts this week.</p>;
  return (
    <ul className="space-y-2" data-testid="my-shifts-list">
      {mine.map((a) => (
        <li key={`${a.work_date}${a.period}`} className="flex flex-wrap items-center gap-4 rounded-lg border bg-white p-4" data-testid={`my-shift-${a.work_date}-${a.period}`}>
          <div className="w-40">
            <div className="font-semibold">{fmtDayLong(a.work_date)}</div>
            <div className="text-sm text-slate-500 tnum">{fmtDate(a.work_date)}</div>
          </div>
          <div className="w-32">
            <div className="font-medium">{a.period}</div>
            <div className="text-sm text-slate-500 tnum">{periodTimes(data.settings, a.period)}</div>
          </div>
          <div className="flex items-center gap-2"><SiteBadge site={a} /> <span className="font-medium">{a.site_name}</span></div>
        </li>
      ))}
    </ul>
  );
};

const FullRota = ({ data, personId }) => {
  const dates = weekDates(data.week_start, data.settings.show_weekends);
  const sites = [...new Map(data.assignments.map((a) => [a.site_id, a])).values()].sort((a, b) => a.site_order - b.site_order);
  if (!sites.length) return <p className="rounded-lg border bg-white p-6 text-slate-600">No assignments in this rota.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border bg-white" data-testid="full-rota-grid">
      <table className="w-full min-w-[900px] border-collapse text-sm">
        <thead className="sticky top-0 bg-slate-100">
          <tr>
            <th className="p-3 text-left font-medium text-slate-600">Site / Period</th>
            {dates.map((d) => <th key={d} className="p-3 text-left font-medium text-slate-600 tnum">{fmtDay(d)} {fmtDM(d)}</th>)}
          </tr>
        </thead>
        <tbody>
          {sites.flatMap((s) => ["AM", "PM"].map((p) => (
            <tr key={s.site_id + p} className="border-t">
              <th className="p-3 text-left font-medium"><div className="flex items-center gap-2"><SiteBadge site={s} />{s.site_name} · {p}</div></th>
              {dates.map((d) => (
                <td key={d} className="p-3 align-top">
                  {data.assignments.filter((a) => a.site_id === s.site_id && a.work_date === d && a.period === p).map((a) => (
                    <div key={a.person_id} className={a.person_id === personId ? "font-semibold text-teal-800" : ""}>{a.person_name}</div>
                  ))}
                </td>
              ))}
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
};

export default function MyRota() {
  const { person, week } = useSession();
  const [data, setData] = useState(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    api.get(`/rota/${week}/published`).then((r) => setData(r.data));
  }, [week]);

  return (
    <div>
      <PageHeader title="My Rota" subtitle={`Week commencing ${fmtDate(week)}`}>
        {data?.published && person.role !== "viewer" && <ExportButtons week={week} version={data.version} />}
      </PageHeader>
      {data && !data.published && (
        <div className="flex items-center gap-3 rounded-lg border bg-white p-6 text-slate-600" data-testid="rota-not-published">
          <CalendarX2 className="h-6 w-6" aria-hidden /> The rota for this week hasn't been published yet.
        </div>
      )}
      {data?.published && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <RotaStatusPill rota={{ status: "published", version: data.version }} />
            <span className="text-sm text-slate-600">{data.status !== "published" ? "Last published" : "Published"} by {data.published_by} on {fmtDateTime(data.published_on)}</span>
            {person.role !== "viewer" && <div className="ml-auto flex items-center gap-3">
              <Label htmlFor="full-rota" className="text-sm">My shifts</Label>
              <Switch id="full-rota" checked={full} onCheckedChange={setFull} data-testid="full-rota-toggle" />
              <Label htmlFor="full-rota" className="text-sm">Full rota</Label>
            </div>}
          </div>
          {data.status !== "published" && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="rota-being-updated">The rota is being updated. You're seeing the last published version (v{data.version}).</p>
          )}
          {full ? <FullRota data={data} personId={person.id} /> : <MyShifts data={data} personId={person.id} />}
          {data.changes?.length > 0 && (
            <section className="rounded-lg border bg-white p-4" data-testid="rota-changes">
              <h2 className="mb-2 font-semibold">Changes in v{data.version}</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{data.changes.map((c) => <li key={c}>{c}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
