import { useState } from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { download, errMsg } from "@/lib/api";

export const ExportButtons = ({ week, version }) => {
  const [busy, setBusy] = useState(null);
  const go = async (kind) => {
    setBusy(kind);
    try {
      await download(`/rota/${week}/export.${kind}`, `rota-${week}-v${version}.${kind}`);
      toast.success(`Exported ${kind === "xlsx" ? "Excel" : "PDF"} file`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" className="h-11" onClick={() => go("xlsx")} disabled={!!busy} data-testid="export-excel-btn">
        {busy === "xlsx" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
        Export Excel
      </Button>
      <Button variant="outline" className="h-11" onClick={() => go("pdf")} disabled={!!busy} data-testid="export-pdf-btn">
        {busy === "pdf" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        Export PDF
      </Button>
    </div>
  );
};
