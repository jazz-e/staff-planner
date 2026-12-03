import { useState } from "react";
import { ArrowRightLeft, Building2, Phone, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { AvailBadge, CoverageChip, SiteBadge } from "@/components/Status";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { fmtDayLong, fmtDate, periodTimes } from "@/lib/week";

const AssignedRow = ({ a, person, avail, sites, locked, onMove, onRemove }) => (
  <li className="rounded-lg border p-3" data-testid={`assigned-${a.person_id}`}>
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium">{person?.name}</span>
      <AvailBadge status={avail?.status} />
    </div>
    {!locked && (
      <div className="mt-2 flex gap-2">
        <Select onValueChange={(v) => onMove(a, v)}>
          <SelectTrigger className="h-11 flex-1" data-testid={`move-select-${a.person_id}`}>
            <ArrowRightLeft className="mr-2 h-4 w-4" /><SelectValue placeholder="Move to site…" />
          </SelectTrigger>
          <SelectContent>
            {sites.filter((s) => s.active && s.id !== a.site_id).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-11 text-red-700" onClick={() => onRemove(a)} data-testid={`remove-assignment-${a.person_id}`}>
          <Trash2 className="mr-1 h-4 w-4" />Remove
        </Button>
      </div>
    )}
  </li>
);

const Candidate = ({ p, av, count, defaultSite, bookedAt, locked, onAssign }) => (
  <li className="rounded-lg border p-3" data-testid={`candidate-${p.id}`}>
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium">{p.name}</span>
      <AvailBadge status={av.status} />
    </div>
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      <span className="tnum">{count} shift(s) this week</span>
      <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" />{defaultSite?.name || "No default site"}</span>
      {p.can_work_reception && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />Reception</span>}
    </div>
    {av.note && <p className="mt-1 text-sm italic text-slate-700">“{av.note}”</p>}
    {bookedAt ? (
      <p className="mt-2 text-sm text-slate-500">Already booked at {bookedAt} for this period</p>
    ) : (
      !locked && (
        <Button className="mt-2 h-11 w-full" variant={av.status === "limited" ? "outline" : "default"} onClick={() => onAssign(p, av)} data-testid={`assign-btn-${p.id}`}>
          <UserPlus className="mr-2 h-4 w-4" />Assign
        </Button>
      )
    )}
  </li>
);

export const AssignDrawer = ({ cell, data, onClose, onChanged, locked }) => {
  const { settings } = useSession();
  const [limitedAsk, setLimitedAsk] = useState(null);
  const [removeAsk, setRemoveAsk] = useState(null);
  if (!cell) return null;
  const site = data.sites.find((s) => s.id === cell.site_id);
  const key = `${cell.site_id}|${cell.work_date}|${cell.period}`;
  const cov = data.coverage.cells[key];
  const pmap = Object.fromEntries(data.people.map((p) => [p.id, p]));
  const smap = Object.fromEntries(data.sites.map((s) => [s.id, s]));
  const avOf = (pid) => data.availability.find((a) => a.person_id === pid && a.work_date === cell.work_date && a.period === cell.period);
  const slotAssigns = data.assignments.filter((a) => a.work_date === cell.work_date && a.period === cell.period);
  const here = slotAssigns.filter((a) => a.site_id === cell.site_id);
  const candidates = data.people
    .filter((p) => p.active)
    .map((p) => ({ p, av: avOf(p.id) }))
    .filter(({ p, av }) => av && av.state === "submitted" && av.status !== "unavailable" && !here.some((a) => a.person_id === p.id));
  const blocked = data.people.filter((p) => p.active && p.role === "staff" && !candidates.some((c) => c.p.id === p.id) && !here.some((a) => a.person_id === p.id)).length;

  const run = async (fn, msg) => {
    try {
      await fn();
      toast.success(msg);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const assign = (p, confirm) =>
    run(() => api.post("/assignments", { work_date: cell.work_date, period: cell.period, site_id: cell.site_id, person_id: p.id, confirm_limited: confirm }), `${p.name} assigned`);
  const onAssign = (p, av) => (av.status === "limited" ? setLimitedAsk({ p, av }) : assign(p, false));
  const onMove = (a, siteId) => run(() => api.patch(`/assignments/${a.id}`, { site_id: siteId, confirm_limited: true }), `Moved to ${smap[siteId].name}`);

  return (
    <Sheet open={!!cell} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-testid="assign-drawer">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2"><SiteBadge site={site} />{site.name}</SheetTitle>
          <SheetDescription className="tnum">{fmtDayLong(cell.work_date)} {fmtDate(cell.work_date)} · {cell.period} {periodTimes(settings, cell.period)}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex items-center gap-3">
          <span className="text-2xl font-semibold tnum" data-testid="drawer-ratio">{cov.assigned} / {cov.required}</span>
          <CoverageChip status={cov.status} testid="drawer-coverage-chip" />
        </div>
        {locked && <p className="mt-3 rounded-md bg-sky-50 p-3 text-sm text-sky-900">This rota is published and locked.</p>}
        <h3 className="mt-6 mb-2 text-sm font-semibold text-slate-700">Assigned here</h3>
        <ul className="space-y-2">
          {here.map((a) => <AssignedRow key={a.id} a={a} person={pmap[a.person_id]} avail={avOf(a.person_id)} sites={data.sites} locked={locked} onMove={onMove} onRemove={setRemoveAsk} />)}
          {!here.length && <li className="text-sm text-slate-500">No one yet.</li>}
        </ul>
        {["available", "limited"].map((st) => (
          <div key={st}>
            <h3 className="mt-6 mb-2 text-sm font-semibold text-slate-700">{st === "available" ? "Available" : "Limited (needs confirmation)"}</h3>
            <ul className="space-y-2" data-testid={`candidates-${st}`}>
              {candidates.filter((c) => c.av.status === st).map(({ p, av }) => {
                const other = slotAssigns.find((a) => a.person_id === p.id);
                return (
                  <Candidate key={p.id} p={p} av={av} count={data.coverage.shift_counts[p.id] || 0} defaultSite={smap[p.default_site_id]}
                    bookedAt={other ? smap[other.site_id]?.name : null} locked={locked} onAssign={onAssign} />
                );
              })}
              {!candidates.some((c) => c.av.status === st) && <li className="text-sm text-slate-500">No one.</li>}
            </ul>
          </div>
        ))}
        <p className="mt-6 text-xs text-slate-500" data-testid="blocked-count">{blocked} other active staff are unavailable or haven't submitted availability, so they can't be assigned.</p>
        <ConfirmDialog
          open={!!limitedAsk}
          onOpenChange={() => setLimitedAsk(null)}
          title={`${limitedAsk?.p.name} is Limited`}
          description={limitedAsk?.av.note ? `Their note: “${limitedAsk.av.note}”. Assign anyway?` : "They marked this slot as Limited. Assign anyway?"}
          confirmLabel="Assign anyway"
          onConfirm={() => assign(limitedAsk.p, true)}
        />
        <ConfirmDialog
          open={!!removeAsk}
          onOpenChange={() => setRemoveAsk(null)}
          title="Remove assignment?"
          description={`${pmap[removeAsk?.person_id]?.name} will be removed from ${site.name} for this slot.`}
          confirmLabel="Remove"
          destructive
          onConfirm={() => run(() => api.delete(`/assignments/${removeAsk.id}`), "Assignment removed")}
        />
      </SheetContent>
    </Sheet>
  );
};
