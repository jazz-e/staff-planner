import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api, errMsg } from "@/lib/api";

export const Field = ({ label, id, children }) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
  </div>
);

export const ToggleField = ({ label, id, checked, onChange }) => (
  <div className="flex h-11 items-center justify-between rounded-md border px-3">
    <Label htmlFor={id}>{label}</Label>
    <Switch id={id} checked={checked} onCheckedChange={onChange} data-testid={id} />
  </div>
);

export const EntityDialog = ({ title, initial, endpoint, onClose, onSaved, children, testid }) => {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { id, ...body } = form;
      if (id) await api.put(`${endpoint}/${id}`, body);
      else await api.post(endpoint, body);
      toast.success("Saved");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" data-testid={testid}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          {children(form, (k, v) => setForm((f) => ({ ...f, [k]: v })))}
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button>
            <Button type="submit" className="h-11" disabled={busy} data-testid={`${testid}-save`}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const TextInput = ({ id, value, onChange, ...rest }) => (
  <Input id={id} className="h-11" value={value ?? ""} onChange={(e) => onChange(e.target.value)} data-testid={id} {...rest} />
);
