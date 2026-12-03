import io
from datetime import date, datetime

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _grid(v, dates, sites):
    s = v["settings"]
    times = {"AM": f"{s['am_start']}–{s['am_end']}", "PM": f"{s['pm_start']}–{s['pm_end']}"}
    header = ["Site", "Period"] + [date.fromisoformat(d).strftime("%a %d/%m") for d in dates]
    rows = []
    for sid, (_, name, code) in sites:
        for per in ("AM", "PM"):
            row = [f"{name} ({code})", f"{per} {times[per]}"]
            for d in dates:
                names = sorted(x["person_name"] for x in v["snapshot"]
                               if x["site_id"] == sid and x["work_date"] == d and x["period"] == per)
                row.append("\n".join(names) if names else "—")
            rows.append(row)
    return header, rows


def _title(wk, v):
    pub = datetime.fromisoformat(v["published_on"]).strftime("%d/%m/%Y %H:%M")
    return (f"Staff rota – week commencing {date.fromisoformat(wk).strftime('%d/%m/%Y')}",
            f"Version {v['version']} · Published by {v['published_by']} on {pub} (UTC)")


def build_xlsx(wk, v, dates, sites) -> bytes:
    header, rows = _grid(v, dates, sites)
    title, sub = _title(wk, v)
    wb = Workbook()
    ws = wb.active
    ws.title = "Rota"
    ws.append([title])
    ws.append([sub])
    ws.append([])
    ws.append(header)
    for r in rows:
        ws.append(r)
    ws["A1"].font = Font(bold=True, size=14)
    thin = Side(style="thin", color="CBD5E1")
    for c in ws[4]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="0F766E")
    for row in ws.iter_rows(min_row=4, max_row=4 + len(rows)):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
            c.border = Border(top=thin, bottom=thin, left=thin, right=thin)
    ws.column_dimensions["A"].width = 26
    ws.column_dimensions["B"].width = 16
    for i in range(len(dates)):
        ws.column_dimensions[chr(ord("C") + i)].width = 24
    if v.get("gap_reason"):
        ws.append([])
        ws.append([f"Published with gaps – reason: {v['gap_reason']}"])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_pdf(wk, v, dates, sites) -> bytes:
    header, rows = _grid(v, dates, sites)
    title, sub = _title(wk, v)
    styles = getSampleStyleSheet()
    cell = styles["BodyText"].clone("cell", fontSize=8, leading=10)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=10 * mm, rightMargin=10 * mm,
                            topMargin=10 * mm, bottomMargin=10 * mm)
    data = [[Paragraph(f"<b>{h}</b>", cell) for h in header]]
    for r in rows:
        data.append([Paragraph(str(x).replace("\n", "<br/>"), cell) for x in r])
    avail = 277 * mm
    first = 40 * mm
    second = 24 * mm
    rest = (avail - first - second) / len(dates)
    t = Table(data, colWidths=[first, second] + [rest] * len(dates), repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
    ]))
    story = [Paragraph(title, styles["Title"]), Paragraph(sub, styles["Normal"]), Spacer(1, 6 * mm), t]
    if v.get("gap_reason"):
        story += [Spacer(1, 4 * mm), Paragraph(f"Published with gaps – reason: {v['gap_reason']}", styles["Normal"])]
    doc.build(story)
    return buf.getvalue()
