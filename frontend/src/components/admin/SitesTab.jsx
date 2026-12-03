import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { SiteBadge } from "@/components/Status";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EntityDialog, Field, TextInput, ToggleField } from "@/components/admin/EntityDialog";

const EMPTY = { name: "", code: "", active: true, display_order: 1, am_required: 1, pm_required: 1, colour: "#0f766e" };
const pick = (s) => Object.fromEntries(["id", ...Object.keys(EMPTY)].map((k) => [k, s[k]]));
const num = (v) => (v === "" ? "" : Number(v));

const SiteForm = ({ form, set }) => (
  <>
    <Field label="Site name" id="site-name"><TextInput id="site-name" value={form.name} onChange={(v) => set("name", v)} required /></Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Short code" id="site-code"><TextInput id="site-code" value={form.code} maxLength={6} onChange={(v) => set("code", v.toUpperCase())} required /></Field>
      <Field label="Display order" id="site-order"><TextInput id="site-order" type="number" min={1} value={form.display_order} onChange={(v) => set("display_order", num(v))} required /></Field>
      <Field label="AM required" id="site-am"><TextInput id="site-am" type="number" min={0} max={50} value={form.am_required} onChange={(v) => set("am_required", num(v))} required /></Field>
      <Field label="PM required" id="site-pm"><TextInput id="site-pm" type="number" min={0} max={50} value={form.pm_required} onChange={(v) => set("pm_required", num(v))} required /></Field>
    </div>
    <Field label="Colour" id="site-colour"><TextInput id="site-colour" type="color" className="h-11 w-24 p-1" value={form.colour} onChange={(v) => set("colour", v)} /></Field>
    <ToggleField id="site-active" label="Active" checked={form.active} onChange={(v) => set("active", v)} />
  </>
);

export const SitesTab = () => {
  const { sites, refresh } = useSession();
  const [edit, setEdit] = useState(null);
  const [deact, setDeact] = useState(null);
  const toggle = async (s) => {
    try {
      await api.put(`/sites/${s.id}`, { ...pick(s), id: undefined, active: !s.active });
      toast.success(s.active ? "Site deactivated" : "Site reactivated");
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button className="h-11" onClick={() => setEdit({ ...EMPTY, display_order: sites.length + 1 })} data-testid="add-site-btn"><Plus className="mr-2 h-4 w-4" />Add site</Button>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full min-w-[700px] text-sm" data-testid="sites-table">
          <thead className="bg-slate-100 text-left text-slate-600">
            <tr><th className="p-3">Order</th><th className="p-3">Site</th><th className="p-3">AM required</th><th className="p-3">PM required</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {sites.map((s) => (
              <tr key={s.id} className="border-t" data-testid={`site-row-${s.id}`}>
                <td className="p-3 tnum">{s.display_order}</td>
                <td className="p-3"><span className="flex items-center gap-2"><SiteBadge site={s} /><span className="font-medium">{s.name}</span></span></td>
                <td className="p-3 tnum">{s.am_required}</td>
                <td className="p-3 tnum">{s.pm_required}</td>
                <td className="p-3">{s.active ? "Active" : "Inactive"}</td>
                <td className="p-3 text-right whitespace-nowrap">
                  <Button variant="ghost" className="h-11" onClick={() => setEdit(pick(s))} data-testid={`edit-site-${s.id}`}><Pencil className="mr-1 h-4 w-4" />Edit</Button>
                  <Button variant="ghost" className="h-11" onClick={() => (s.active ? setDeact(s) : toggle(s))} data-testid={`toggle-site-${s.id}`}>{s.active ? "Deactivate" : "Reactivate"}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <EntityDialog testid="site-dialog" title={edit.id ? "Edit site" : "Add site"} initial={edit} endpoint="/sites" onClose={() => setEdit(null)} onSaved={refresh}>
          {(form, set) => <SiteForm form={form} set={set} />}
        </EntityDialog>
      )}
      <ConfirmDialog open={!!deact} onOpenChange={() => setDeact(null)} title={`Deactivate ${deact?.name}?`}
        description="It stays in past rotas but can't be used for new assignments." confirmLabel="Deactivate" destructive onConfirm={() => toggle(deact)} />
    </div>
  );
};
