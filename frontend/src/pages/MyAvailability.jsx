import { useCallback, useEffect, useState } from "react";
import { Copy, Eraser, Loader2, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { AVAIL_OPTIONS } from "@/components/Status";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { addDays, fmtDayLong, fmtDate, fmtDateTime, periodTimes, todayISO, weekDates } from "@/lib/week";
import { cn } from "@/lib/utils";

const toMap = (rows, shift = 0) =>
  Object.fromEntries(rows.map((r) => [`${addDays(r.work_date, shift)}|${r.period}`, { status: r.status, note: r.note || "" }]));

const SlotRow = ({ date, period, value, onChange, disabled, settings }) => (
  <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center" data-testid={`slot-${date}-${period}`}>
    <div className="w-28 shrink-0">
      <div className="font-semibold">{period}</div>
      <div className="text-xs text-slate-500 tnum">{periodTimes(settings, period)}</div>
    </div>
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`${period} availability`}>
      {AVAIL_OPTIONS.map((o) => {
        const on = value?.status === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange({ ...value, status: on ? null : o.value })}
            data-testid={`slot-${date}-${period}-${o.value}`}
            className={cn("inline-flex h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors disabled:opacity-50",
              on ? o.cls + " border-transparent" : "bg-white text-slate-600 hover:bg-slate-50")}
          >
            <o.Icon className="h-4 w-4" aria-hidden /> {o.label}
          </button>
        );
      })}
    </div>
    <Input
      className="h-11 sm:ml-2 sm:flex-1"
      placeholder="Note (optional)"
      value={value?.note || ""}
      disabled={disabled || !value?.status}
      maxLength={300}
      onChange={(e) => onChange({ ...value, note: e.target.value })}
      data-testid={`slot-${date}-${period}-note`}
    />
  </div>
);

export default function MyAvailability() {
  const { person, week, settings } = useSession();
  const readOnly = person.role === "viewer";
  const [slots, setSlots] = useState({});
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [source, setSource] = useState(null);
  const dates = weekDates(week, settings.show_weekends);
  const today = todayISO();
  const editable = dates.filter((d) => d >= today);

  const load = useCallback(async () => {
    const r = await api.get("/availability", { params: { week, person_id: person.id } });
    setRows(r.data);
    setSlots(toMap(r.data));
    setSource(null);
  }, [week, person.id]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (key, v) => setSlots((s) => ({ ...s, [key]: v }));

  const copyLast = async () => {
    const r = await api.get("/availability", { params: { week: addDays(week, -7), person_id: person.id } });
    if (!r.data.length) return toast.info("No availability found for last week.");
    const copied = toMap(r.data, 7);
    setSlots((s) => {
      const n = { ...s };
      editable.forEach((d) => ["AM", "PM"].forEach((p) => { if (copied[`${d}|${p}`]) n[`${d}|${p}`] = copied[`${d}|${p}`]; }));
      return n;
    });
    setSource(addDays(week, -7));
    toast.success("Copied last week. Review, then save or submit.");
  };

  const clearWeek = () => {
    setSlots((s) => {
      const n = { ...s };
      editable.forEach((d) => ["AM", "PM"].forEach((p) => { n[`${d}|${p}`] = { status: null, note: "" }; }));
      return n;
    });
    toast.info("Week cleared. Save to keep the change.");
  };

  const save = async (submit) => {
    setBusy(submit ? "submit" : "draft");
    try {
      const payload = editable.flatMap((d) => ["AM", "PM"].map((p) => ({ work_date: d, period: p, status: slots[`${d}|${p}`]?.status || null, note: slots[`${d}|${p}`]?.note || "" })));
      await api.put("/availability/week", { person_id: person.id, week_start: week, slots: payload, submit, source_week: source });
      toast.success(submit ? "Availability submitted" : "Draft saved");
      await load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const unset = editable.flatMap((d) => ["AM", "PM"].filter((p) => !slots[`${d}|${p}`]?.status)).length;
  const weekRows = rows.filter((r) => dates.includes(r.work_date));
  const submittedOn = weekRows.filter((r) => r.state === "submitted").map((r) => r.submitted_on).sort().pop();
  const state = !weekRows.length ? "Not started" : weekRows.every((r) => r.state === "submitted") ? "Submitted" : "Draft";

  return (
    <div>
      <PageHeader title="My Availability" subtitle={`Week commencing ${fmtDate(week)} · ${state}${submittedOn ? ` on ${fmtDateTime(submittedOn)}` : ""}`}>
        {!readOnly && <>
          <Button variant="outline" className="h-11" onClick={copyLast} disabled={!editable.length} data-testid="copy-last-week-btn"><Copy className="mr-2 h-4 w-4" />Copy last week</Button>
          <Button variant="outline" className="h-11" onClick={() => setConfirm("clear")} disabled={!editable.length} data-testid="clear-week-btn"><Eraser className="mr-2 h-4 w-4" />Clear week</Button>
          <Button variant="outline" className="h-11" onClick={() => save(false)} disabled={!!busy || !editable.length} data-testid="save-draft-btn">
            {busy === "draft" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save draft
          </Button>
          <Button className="h-11" onClick={() => setConfirm("submit")} disabled={!!busy || !editable.length} data-testid="submit-availability-btn">
            {busy === "submit" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Submit
          </Button>
        </>}
      </PageHeader>
      {readOnly && <p className="mb-4 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900" data-testid="availability-view-only">Viewer account: you can view your availability but cannot change it.</p>}
      {!editable.length && <p className="mb-4 rounded-lg border bg-slate-100 p-4 text-sm text-slate-700" data-testid="availability-past-week">This week is in the past and can't be changed.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {dates.map((d) => (
          <section key={d} className={cn("rounded-lg border bg-white px-4 fade-up", d < today && "opacity-60")} data-testid={`day-card-${d}`}>
            <h2 className="flex items-baseline justify-between border-b py-3 font-semibold">
              {fmtDayLong(d)} <span className="text-sm font-normal text-slate-500 tnum">{fmtDate(d)}{d < today ? " · past" : ""}</span>
            </h2>
            <div className="divide-y">
              {["AM", "PM"].map((p) => (
                <SlotRow key={p} date={d} period={p} settings={settings} value={slots[`${d}|${p}`]} disabled={readOnly || d < today} onChange={(v) => set(`${d}|${p}`, v)} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <ConfirmDialog
        open={confirm === "clear"}
        onOpenChange={() => setConfirm(null)}
        title="Clear this week?"
        description="All editable slots for this week will be emptied. Nothing is saved until you save or submit."
        confirmLabel="Clear week"
        destructive
        onConfirm={clearWeek}
      />
      <ConfirmDialog
        open={confirm === "submit"}
        onOpenChange={() => setConfirm(null)}
        title="Submit availability?"
        description={unset ? `${unset} slot(s) are not set. You can't be assigned to slots you leave empty.` : "All slots are set. Creators will be able to assign you to Available and Limited slots."}
        confirmLabel="Submit"
        onConfirm={() => save(true)}
      />
    </div>
  );
}
