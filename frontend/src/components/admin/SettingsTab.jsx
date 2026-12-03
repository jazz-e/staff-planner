import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { Field, TextInput, ToggleField } from "@/components/admin/EntityDialog";

export const SettingsTab = () => {
  const { settings, refresh } = useSession();
  const [form, setForm] = useState({ am_start: settings.am_start, am_end: settings.am_end, pm_start: settings.pm_start, pm_end: settings.pm_end, show_weekends: settings.show_weekends });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    if (form.am_start >= form.am_end || form.pm_start >= form.pm_end) return toast.error("Each period must end after it starts.");
    try {
      await api.put("/settings", form);
      toast.success("Settings saved");
      refresh();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <form onSubmit={save} className="max-w-xl space-y-5 rounded-lg border bg-white p-5" data-testid="settings-form">
      <div className="grid grid-cols-2 gap-3">
        <Field label="AM starts" id="set-am-start"><TextInput id="set-am-start" type="time" value={form.am_start} onChange={(v) => set("am_start", v)} required /></Field>
        <Field label="AM ends" id="set-am-end"><TextInput id="set-am-end" type="time" value={form.am_end} onChange={(v) => set("am_end", v)} required /></Field>
        <Field label="PM starts" id="set-pm-start"><TextInput id="set-pm-start" type="time" value={form.pm_start} onChange={(v) => set("pm_start", v)} required /></Field>
        <Field label="PM ends" id="set-pm-end"><TextInput id="set-pm-end" type="time" value={form.pm_end} onChange={(v) => set("pm_end", v)} required /></Field>
      </div>
      <ToggleField id="set-weekends" label="Show Saturday and Sunday" checked={form.show_weekends} onChange={(v) => set("show_weekends", v)} />
      <Button type="submit" className="h-11" data-testid="save-settings-btn">Save settings</Button>
    </form>
  );
};
