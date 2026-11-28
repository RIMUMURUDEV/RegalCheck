from io import BytesIO, StringIO
import csv
from flask import send_file
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import simpleSplit
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


def export(q):
    stream = BytesIO()
    fmt = q["fmt"]
    rows = q["rows"]
    head = rows[0]
    if not 1 <= len(head) <= 18 or any(len(r) != len(head) for r in rows):
        raise ValueError("Tabellenformat prüfen")

    def safe(x):
        if isinstance(x, str) and x.lstrip().startswith(("=", "+", "-", "@")):
            return "'" + x
        return x

    rows = [[safe(x) for x in r] for r in rows]
    if fmt == "csv":
        out = StringIO()
        csv.writer(out, delimiter=";").writerows(rows)
        stream.write(out.getvalue().encode("utf-8-sig"))
    elif fmt == "xlsx":
        book = Workbook()
        sheet = book.active
        sheet.title = "RegalCheck"
        sheet.freeze_panes = "B2"
        sheet.sheet_view.showGridLines = False
        for row in rows:
            sheet.append(row)
        for cell in sheet[1]:
            cell.font = Font(color="FFFFFF", bold=True)
            cell.fill = PatternFill("solid", fgColor="12483F")
        sheet.auto_filter.ref = sheet.dimensions
        for i, col in enumerate(zip(*rows), 1):
            sheet.column_dimensions[get_column_letter(i)].width = min(
                85, max(16, max(len(str(x)) for x in col) + 5)
            )
            for cell in sheet[get_column_letter(i)][1:]:
                if isinstance(cell.value, float):
                    cell.number_format = "#,##0.00"
        meta = book.create_sheet("Kontext")
        meta.append(["Auswertung", safe(q["title"])])
        meta.append(["Auswahl", safe(q["context"])])
        meta.column_dimensions["A"].width = 20
        meta.column_dimensions["B"].width = 110
        book.save(stream)
    elif fmt == "pdf":
        w, h = landscape(A4)
        c = Canvas(stream, pagesize=(w, h))
        width = (w - 60) / len(head)

        def line(row, y, header=False):
            c.setFillColorRGB(0.08, 0.27, 0.25) if header else c.setFillColorRGB(
                0.92, 0.96, 0.94
            )
            font = "Helvetica-Bold" if header else "Helvetica"
            lines = [
                simpleSplit(
                    str(round(v, 2) if isinstance(v, float) else v), font, 8, width - 8
                )
                for v in row
            ]
            height = max(1, max(map(len, lines))) * 10 + 9
            c.rect(30, y - height, w - 60, height - 1, stroke=0, fill=1)
            c.setFillColorRGB(1, 1, 1) if header else c.setFillColorRGB(0.08, 0.2, 0.2)
            c.setFont(font, 8)
            for i, parts in enumerate(lines):
                for j, t in enumerate(parts):
                    c.drawString(34 + i * width, y - 12 - j * 10, t)
            return y - height

        y = 0
        for row in rows[1:] or [[""] * len(head)]:
            if y < 100:
                if y:
                    c.showPage()
                c.setFillColorRGB(0.05, 0.3, 0.25)
                c.setFont("Helvetica-Bold", 18)
                c.drawString(30, h - 40, "RegalCheck   /   " + q["title"][:62])
                c.setFont("Helvetica", 10)
                for j, t in enumerate(
                    simpleSplit(q["context"], "Helvetica", 10, w - 60)[:3]
                ):
                    c.drawString(30, h - 59 - j * 12, t)
                c.drawString(30, 18, "RegalCheck 2.0    /    " + str(c.getPageNumber()))
                y = line(head, h - 97, True)
            y = line(row, y)
        c.save()
    else:
        raise ValueError("Format prüfen")
    stream.seek(0)
    return send_file(stream, as_attachment=True, download_name="RegalCheck." + fmt)
