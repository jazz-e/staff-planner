import { AlertTriangle, CheckCircle2, CircleSlash, Clock, Lock, Pencil, PlusCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const COVER = {
  covered: { label: "Covered", cls: "bg-green-50 text-green-800 ring-1 ring-green-200", Icon: CheckCircle2 },
  gap: { label: "Gap", cls: "bg-red-50 text-red-800 ring-1 ring-red-200", Icon: AlertTriangle },
  over: { label: "Over", cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", Icon: PlusCircle },
};

export const CoverageChip = ({ status, testid }) => {
  const c = COVER[status];
  return (
    <span className={cn(pill, c.cls)} data-testid={testid}>
      <c.Icon className="h-3.5 w-3.5" aria-hidden /> {c.label}
    </span>
  );
};

const AVAIL = {
  available: { label: "Available", cls: "bg-green-50 text-green-800 ring-1 ring-green-200", Icon: CheckCircle2 },
  limited: { label: "Limited", cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", Icon: Clock },
  unavailable: { label: "Unavailable", cls: "bg-rose-50 text-rose-800 ring-1 ring-rose-200", Icon: CircleSlash },
};

export const AvailBadge = ({ status, testid }) => {
  const a = AVAIL[status];
  if (!a) return <span className={cn(pill, "bg-slate-100 text-slate-600")}>Not set</span>;
  return (
    <span className={cn(pill, a.cls)} data-testid={testid}>
      <a.Icon className="h-3.5 w-3.5" aria-hidden /> {a.label}
    </span>
  );
};

export const AVAIL_OPTIONS = Object.entries(AVAIL).map(([value, v]) => ({ value, ...v }));

export const RotaStatusPill = ({ rota }) => {
  const pub = rota?.status === "published";
  return (
    <span
      data-testid="rota-status-pill"
      className={cn(pill, "text-sm px-3 py-1", pub ? "bg-sky-50 text-sky-800 ring-1 ring-sky-200" : "bg-slate-100 text-slate-700 ring-1 ring-slate-200")}
    >
      {pub ? <Lock className="h-3.5 w-3.5" aria-hidden /> : <Pencil className="h-3.5 w-3.5" aria-hidden />}
      {pub ? "Published" : "Draft"} · v{rota?.version || 0}
    </span>
  );
};

const ROLE = { admin: "bg-slate-900 text-white", creator: "bg-teal-700 text-white", staff: "bg-slate-200 text-slate-800", viewer: "bg-sky-100 text-sky-800" };
export const ROLE_LABEL = { admin: "Admin", creator: "Creator", staff: "Staff", viewer: "Viewer" };

export const RoleBadge = ({ role }) => (
  <span className={cn(pill, ROLE[role])} data-testid="role-badge">{ROLE_LABEL[role]}</span>
);

export const SiteBadge = ({ site }) => (
  <span
    className="inline-flex min-w-[2.25rem] justify-center rounded-full px-2 py-0.5 text-xs font-bold text-white"
    style={{ backgroundColor: site?.colour || site?.site_colour || "#0f766e" }}
  >
    {site?.code || site?.site_code}
  </span>
);
