import { ShieldAlert } from "lucide-react";
import { useSession } from "@/context/Session";
import { ROLE_LABEL } from "@/components/Status";

const initials = (n) => n.replace(/^Sample (Staff|Creator) – /, "").split(" ").map((w) => w[0]).slice(0, 2).join("");

const PersonCard = ({ p, onPick }) => (
  <button
    onClick={() => onPick(p.id)}
    data-testid={`pick-person-${p.id}`}
    className="flex min-h-[64px] w-full items-center gap-3 rounded-lg border bg-white p-3 text-left transition-colors hover:border-teal-600 hover:bg-teal-50"
  >
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">{initials(p.name)}</span>
    <span className="min-w-0">
      <span className="block truncate font-medium">{p.name}</span>
      <span className="block truncate text-xs text-slate-500">{p.email || "No email"}</span>
    </span>
  </button>
);

export default function PersonPicker() {
  const { people, choose } = useSession();
  const active = people.filter((p) => p.active);
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-12 md:py-16">
        <div className="mb-8 fade-up">
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-lg bg-teal-700 text-lg font-bold text-white">SP</div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Shift Planner</h1>
          <p className="mt-3 text-base text-slate-600 md:text-lg">Choose who you are to continue.</p>
        </div>
        <div className="mb-8 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="trial-mode-banner">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p>Trial mode: there are no passwords yet, so anyone can open the app as any person. Don't enter real staff data until sign-in is added.</p>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {["admin", "creator", "staff"].map((role, i) => (
            <section key={role} className="fade-up" style={{ animationDelay: `${i * 70}ms` }} data-testid={`picker-group-${role}`}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{ROLE_LABEL[role]}</h2>
              <div className="space-y-2">
                {active.filter((p) => p.role === role).map((p) => <PersonCard key={p.id} p={p} onPick={choose} />)}
                {!active.some((p) => p.role === role) && <p className="text-sm text-slate-500">No one yet.</p>}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
