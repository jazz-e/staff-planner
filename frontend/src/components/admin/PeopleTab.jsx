import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errMsg } from "@/lib/api";
import { useSession } from "@/context/Session";
import { RoleBadge } from "@/components/Status";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EntityDialog, Field, TextInput, ToggleField } from "@/components/admin/EntityDialog";

const EMPTY = { name: "", email: "", role: "staff", staff_ref: "", default_site_id: null, active: true, can_work_reception: false, notes: "" };
const pick = (p) => Object.fromEntries(["id", ...Object.keys(EMPTY)].map((k) => [k, p[k]]));

const PersonForm = ({ form, set, sites }) => (
  <>
    <Field label="Name" id="person-name"><TextInput id="person-name" value={form.name} onChange={(v) => set("name", v)} required /></Field>
    <Field label="Email" id="person-email"><TextInput id="person-email" type="email" value={form.email} onChange={(v) => set("email", v)} /></Field>
    <Field label="Role" id="person-role">
      <Select value={form.role} onValueChange={(v) => set("role", v)}>
        <SelectTrigger className="h-11" id="person-role" data-testid="person-role"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="admin">Admin</SelectItem><SelectItem value="creator">Creator</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
      </Select>
    </Field>
    <Field label="Default site" id="person-site">
      <Select value={form.default_site_id || "none"} onValueChange={(v) => set("default_site_id", v === "none" ? null : v)}>
        <SelectTrigger className="h-11" id="person-site" data-testid="person-site"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">None</SelectItem>
          {sites.filter((s) => s.active || s.id === form.default_site_id).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
    <Field label="Staff ID (optional)" id="person-ref"><TextInput id="person-ref" value={form.staff_ref} onChange={(v) => set("staff_ref", v)} /></Field>
    <Field label="Planning note (no HR or health details)" id="person-notes"><TextInput id="person-notes" value={form.notes} onChange={(v) => set("notes", v)} /></Field>
    <ToggleField id="person-reception" label="Can work reception" checked={form.can_work_reception} onChange={(v) => set("can_work_reception", v)} />
    <ToggleField id="person-active" label="Active" checked={form.active} onChange={(v) => set("active", v)} />
  </>
);

export const PeopleTab = () => {
  const { people, sites, refresh } = useSession();
  const [edit, setEdit] = useState(null);
  const [deact, setDeact] = useState(null);
  const smap = Object.fromEntries(sites.map((s) => [s.id, s]));
  const toggle = async (p) => {
    try {
      await api.put(`/people/${p.id}`, { ...pick(p), id: undefined, active: !p.active });
      toast.success(p.active ? "Deactivated" : "Reactivated");
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button className="h-11" onClick={() => setEdit(EMPTY)} data-testid="add-person-btn"><Plus className="mr-2 h-4 w-4" />Add person</Button>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full min-w-[760px] text-sm" data-testid="people-table">
          <thead className="bg-slate-100 text-left text-slate-600">
            <tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Default site</th><th className="p-3">Reception</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-t" data-testid={`person-row-${p.id}`}>
                <td className="p-3"><div className="font-medium">{p.name}</div><div className="text-xs text-slate-500">{p.email}</div></td>
                <td className="p-3"><RoleBadge role={p.role} /></td>
                <td className="p-3">{smap[p.default_site_id]?.name || "—"}</td>
                <td className="p-3">{p.can_work_reception ? "Yes" : "No"}</td>
                <td className="p-3">{p.active ? "Active" : "Inactive"}</td>
                <td className="p-3 text-right whitespace-nowrap">
                  <Button variant="ghost" className="h-11" onClick={() => setEdit(pick(p))} data-testid={`edit-person-${p.id}`}><Pencil className="mr-1 h-4 w-4" />Edit</Button>
                  <Button variant="ghost" className="h-11" onClick={() => (p.active ? setDeact(p) : toggle(p))} data-testid={`toggle-person-${p.id}`}>{p.active ? "Deactivate" : "Reactivate"}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <EntityDialog testid="person-dialog" title={edit.id ? "Edit person" : "Add person"} initial={edit} endpoint="/people" onClose={() => setEdit(null)} onSaved={refresh}>
          {(form, set) => <PersonForm form={form} set={set} sites={sites} />}
        </EntityDialog>
      )}
      <ConfirmDialog open={!!deact} onOpenChange={() => setDeact(null)} title={`Deactivate ${deact?.name}?`}
        description="They stay in past rotas but can't be picked or assigned in new ones." confirmLabel="Deactivate" destructive onConfirm={() => toggle(deact)} />
    </div>
  );
};
