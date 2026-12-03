import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, Send, Undo2, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { PageHeader } from "@/components/AppShell";
import { RotaStatusPill } from "@/components/Status";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ExportButtons } from "@/components/ExportButtons";
import { usePlanner } from "@/pages/Planner";
import { fmtDateTime } from "@/lib/week";

const Check = ({ ok, label, value, Icon, id }) => (
  <div className={`flex items-center gap-3 rounded-lg border p-4 ${ok ? "bg-white" : "border-amber-200 bg-amber-50"}`} data-testid={`check-${id}`}>
    {ok ? <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden /> : <Icon className="h-5 w-5 text-amber-700" aria-hidden />}
    <div>
      <div className="text-2xl font-semibold tnum">{value}</div>
      <div className="text-sm text-slate-600">{label}</div>
    </div>
  </div>
);

const Version = ({ v }) => (
  <li className="rounded-lg border bg-white p-4" data-testid={`version-${v.version}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold">Version {v.version}</span>
      <span className="text-sm text-slate-600">{v.published_by} · {fmtDateTime(v.published_on)}</span>
    </div>
    <p className="mt-1 text-sm text-slate-600 tnum">{v.assignment_count} assignments · {v.gaps_count} gaps · {v.limited_count} limited · {v.unsubmitted_count} not submitted</p>
    {v.gap_reason && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">Gap reason: {v.gap_reason}</p>}
    {v.changes.length > 0 && (
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-700">{v.changes.map((c) => <li key={c}>{c}</li>)}</ul>
    )}
  </li>
);

export default function Publish() {
  const { week } = useSession();
  const [data, load] = usePlanner(week);
  const [versions, setVersions] = useState([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const loadVersions = useCallback(() => api.get(`/rota/${week}/versions`).then((r) => setVersions(r.data)), [week]);
  useEffect(() => {
    loadVersions();
    setReason("");
  }, [loadVersions]);
  if (!data) return null;
  const cov = data.coverage;
  const pmap = Object.fromEntries(data.people.map((p) => [p.id, p]));
  const published = data.rota.status === "published";
  const needsReason = cov.gaps.length > 0;
  const canPublish = !needsReason || reason.trim().length >= 3;

  const act = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      await Promise.all([load(), loadVersions()]);
      setReason("");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Publish & Review" subtitle={published ? `Published by ${data.rota.published_by} on ${fmtDateTime(data.rota.published_on)}` : "Check issues before publishing"}>
        <RotaStatusPill rota={data.rota} />
        {versions.length > 0 && <ExportButtons week={week} version={versions[0].version} />}
      </PageHeader>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Check id="gaps" ok={!cov.gaps.length} value={cov.gaps.length} label="Coverage gaps" Icon={AlertTriangle} />
        <Check id="limited" ok={!cov.limited_assignment_ids.length} value={cov.limited_assignment_ids.length} label="Limited assignments" Icon={Clock} />
        <Check id="unsubmitted" ok={!cov.unsubmitted_person_ids.length} value={cov.unsubmitted_person_ids.length} label="Staff not submitted" Icon={UserX} />
        <Check id="over" ok={!cov.over.length} value={cov.over.length} label="Over-staffed slots" Icon={AlertTriangle} />
      </div>
      {cov.unsubmitted_person_ids.length > 0 && (
        <p className="mb-6 text-sm text-slate-600" data-testid="unsubmitted-names">Not submitted: {cov.unsubmitted_person_ids.map((id) => pmap[id]?.name).join(", ")}</p>
      )}
      <section className="mb-8 rounded-lg border bg-white p-5">
        {published ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-slate-700">This rota is published and locked. Switch it back to Draft to make changes. Changes will be listed on the next version.</p>
            <Button variant="outline" className="h-11 text-red-700" onClick={() => setAsk(true)} disabled={busy} data-testid="unpublish-btn">
              <Undo2 className="mr-2 h-4 w-4" />Switch back to Draft
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {needsReason && (
              <div className="space-y-2">
                <Label htmlFor="gap-reason">This rota has {cov.gaps.length} gap(s). Reason for publishing anyway (required)</Label>
                <Textarea id="gap-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Agency cover arranged for Shenstone PM" data-testid="gap-reason-input" />
              </div>
            )}
            <Button className="h-11" disabled={!canPublish || busy} onClick={() => act(() => api.post(`/rota/${week}/publish`, { gap_reason: reason }), "Rota published")} data-testid="publish-btn">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Publish as v{(versions[0]?.version || 0) + 1}
            </Button>
          </div>
        )}
      </section>
      <h2 className="mb-3 text-lg font-semibold">Version history</h2>
      <ul className="space-y-3" data-testid="version-history">
        {versions.map((v) => <Version key={v.id} v={v} />)}
        {!versions.length && <li className="text-sm text-slate-500">Not published yet.</li>}
      </ul>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        title="Switch rota back to Draft?"
        description="Staff will keep seeing the last published version until you publish again. The planner will be unlocked."
        confirmLabel="Switch to Draft"
        destructive
        onConfirm={() => act(() => api.post(`/rota/${week}/unpublish`), "Rota is back in Draft")}
      />
    </div>
  );
}
