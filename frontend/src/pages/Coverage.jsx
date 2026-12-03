import { useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { CoverageChip, SiteBadge } from "@/components/Status";
import { usePlanner } from "@/pages/Planner";
import { fmtDay, fmtDM } from "@/lib/week";

const Stat = ({ label, value, id }) => (
  <div className="rounded-lg border bg-white p-4" data-testid={`coverage-stat-${id}`}>
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="mt-1 text-3xl font-semibold tnum">{value}</div>
  </div>
);

const Panel = ({ title, children, id }) => (
  <section className="rounded-lg border bg-white" data-testid={`coverage-panel-${id}`}>
    <h2 className="border-b p-4 font-semibold">{title}</h2>
    <div className="p-4">{children}</div>
  </section>
);

const SlotList = ({ items, smap }) =>
  items.length ? (
    <ul className="divide-y">
      {items.map((c) => (
        <li key={`${c.site_id}${c.work_date}${c.period}`} className="grid grid-cols-[1fr_8rem_3rem_5.5rem] items-center gap-2 py-2 text-sm">
          <span className="flex items-center gap-2"><SiteBadge site={smap[c.site_id]} />{smap[c.site_id]?.name}</span>
          <span className="tnum">{fmtDay(c.work_date)} {fmtDM(c.work_date)} {c.period}</span>
          <span className="tnum">{c.assigned}/{c.required}</span>
          <span><CoverageChip status={c.status} /></span>
        </li>
      ))}
    </ul>
  ) : <p className="text-sm text-slate-500">None.</p>;

export default function Coverage() {
  const { week } = useSession();
  const [data] = usePlanner(week);
  if (!data) return null;
  const cov = data.coverage;
  const smap = Object.fromEntries(data.sites.map((s) => [s.id, s]));
  const pmap = Object.fromEntries(data.people.map((p) => [p.id, p]));
  const counts = data.people.filter((p) => (p.active && p.role === "staff") || cov.shift_counts[p.id]).map((p) => ({ p, n: cov.shift_counts[p.id] || 0 })).sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));

  return (
    <div>
      <PageHeader title="Coverage Dashboard" subtitle="Gaps, over-staffing and available staff not yet used this week" />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat id="gaps" label="Gaps" value={cov.gaps.length} />
        <Stat id="over" label="Over-staffed" value={cov.over.length} />
        <Stat id="unused" label="Unused available staff" value={cov.unused.length} />
        <Stat id="limited" label="Limited assignments" value={cov.limited_assignment_ids.length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel id="gaps" title="Gaps"><SlotList items={cov.gaps} smap={smap} /></Panel>
        <Panel id="over" title="Sites with too many people"><SlotList items={cov.over} smap={smap} /></Panel>
        <Panel id="unused" title="Available staff not used">
          {cov.unused.length ? (
            <ul className="divide-y">
              {cov.unused.map((u) => (
                <li key={u.person_id} className="py-2 text-sm">
                  <div className="font-medium">{pmap[u.person_id]?.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {u.slots.map((s) => (
                      <span key={s.work_date + s.period} className={`rounded-full px-2 py-0.5 text-xs tnum ${s.status === "limited" ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800"}`}>
                        {fmtDay(s.work_date)} {s.period}{s.status === "limited" ? " (Limited)" : ""}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">None.</p>}
        </Panel>
        <Panel id="shift-counts" title="Shifts per person this week">
          <ul className="divide-y">
            {counts.map(({ p, n }) => (
              <li key={p.id} className="flex items-center justify-between py-2 text-sm" data-testid={`shift-count-${p.id}`}>
                <span>{p.name}</span>
                <span className="font-semibold tnum">{n}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
