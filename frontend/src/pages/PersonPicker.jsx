import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSession } from "@/context/Session";
import { ROLE_LABEL } from "@/components/Status";
import { errMsg } from "@/lib/api";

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
      <span className="block truncate text-xs text-slate-500">{ROLE_LABEL[p.role]}</span>
    </span>
  </button>
);

export default function PersonPicker() {
  const { profiles, signIn, setupRequired } = useSession();
  const [selected, setSelected] = useState(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = setupRequired ? profiles.filter((p) => p.role === "admin") : profiles;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(selected.id, password);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-12 md:py-16">
        <div className="mb-8 fade-up">
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-lg bg-teal-700 text-lg font-bold text-white">SP</div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Shift Planner</h1>
          <p className="mt-3 text-base text-slate-600 md:text-lg">
            {setupRequired ? "Choose an administrator and set the first password." : "Choose your profile and enter your password."}
          </p>
        </div>
        {selected && (
          <form onSubmit={submit} className="mb-8 max-w-md space-y-3 rounded-lg border bg-white p-4">
            <label htmlFor="profile-password" className="block font-medium">
              {setupRequired ? "Set password for" : "Password for"} {selected.name}
            </label>
            <Input id="profile-password" type="password" autoComplete={setupRequired ? "new-password" : "current-password"}
              minLength={12} maxLength={1024} required value={password} onChange={(e) => setPassword(e.target.value)} />
            {setupRequired && <p className="text-sm text-slate-600">Use at least 12 characters. An administrator must set passwords for other profiles.</p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={busy}>{setupRequired ? "Set password and sign in" : "Sign in"}</Button>
          </form>
        )}
        <div className="grid gap-8 md:grid-cols-3">
          {["admin", "creator", "staff", "viewer"].map((role, i) => (
            <section key={role} className="fade-up" style={{ animationDelay: `${i * 70}ms` }} data-testid={`picker-group-${role}`}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{ROLE_LABEL[role]}</h2>
              <div className="space-y-2">
                {active.filter((p) => p.role === role).map((p) => <PersonCard key={p.id} p={p} onPick={() => { setSelected(p); setPassword(""); setError(""); }} />)}
                {!active.some((p) => p.role === role) && <p className="text-sm text-slate-500">No one yet.</p>}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
