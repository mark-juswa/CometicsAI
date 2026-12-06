export type ReportCell = string | number | Date | null | undefined;

function xml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
function column(index: number) {
  let value = index + 1,
    out = "";
  while (value) {
    const rem = (value - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    value = Math.floor((value - 1) / 26);
  }
  return out;
}
const encoder = new TextEncoder();
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function u16(view: DataView, at: number, value: number) {
  view.setUint16(at, value, true);
}
function u32(view: DataView, at: number, value: number) {
  view.setUint32(at, value >>> 0, true);
}
function zip(files: { name: string; content: string }[]) {
  const local: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name),
      data = encoder.encode(file.content),
      sum = crc(data);
    const header = new Uint8Array(30 + name.length),
      hv = new DataView(header.buffer);
    u32(hv, 0, 0x04034b50);
    u16(hv, 4, 20);
    u16(hv, 6, 0x0800);
    u16(hv, 8, 0);
    u32(hv, 14, sum);
    u32(hv, 18, data.length);
    u32(hv, 22, data.length);
    u16(hv, 26, name.length);
    u16(hv, 28, 0);
    header.set(name, 30);
    local.push(header, data);
    const dir = new Uint8Array(46 + name.length),
      dv = new DataView(dir.buffer);
    u32(dv, 0, 0x02014b50);
    u16(dv, 4, 20);
    u16(dv, 6, 20);
    u16(dv, 8, 0x0800);
    u16(dv, 10, 0);
    u32(dv, 16, sum);
    u32(dv, 20, data.length);
    u32(dv, 24, data.length);
    u16(dv, 28, name.length);
    u16(dv, 30, 0);
    u16(dv, 32, 0);
    u16(dv, 34, 0);
    u16(dv, 36, 0);
    u32(dv, 38, 0);
    u32(dv, 42, offset);
    dir.set(name, 46);
    central.push(dir);
    offset += header.length + data.length;
  }
  const centralSize = central.reduce((n, item) => n + item.length, 0),
    end = new Uint8Array(22),
    ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50);
  u16(ev, 8, files.length);
  u16(ev, 10, files.length);
  u32(ev, 12, centralSize);
  u32(ev, 16, offset);
  const all = [...local, ...central, end],
    size = all.reduce((n, item) => n + item.length, 0),
    result = new Uint8Array(size);
  let at = 0;
  for (const item of all) {
    result.set(item, at);
    at += item.length;
  }
  return result;
}
function sheetXml(rows: ReportCell[][], summary = false) {
  const max = Math.max(1, ...rows.map((r) => r.length)),
    widths = Array.from({ length: max }, (_, i) =>
      Math.min(
        46,
        Math.max(12, ...rows.map((r) => String(r[i] ?? "").length + 2)),
      ),
    );
  const cols = widths
    .map(
      (w, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
    )
    .join("");
  const data = rows
    .map(
      (row, ri) =>
        `<row r="${ri + 1}">${row
          .map((value, ci) => {
            const ref = column(ci) + (ri + 1),
              label = String(rows[0]?.[ci] ?? "");
            if (
              value instanceof Date ||
              (typeof value === "string" &&
                /date|received|expir|day|from|through|earned|completed/i.test(
                  label,
                ) &&
                /^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(value))
            ) {
              const parsed = value instanceof Date ? value : new Date(value);
              if (Number.isFinite(parsed.getTime())) {
                const dayOnly =
                  typeof value === "string" && value.length === 10;
                return `<c r="${ref}" s="${dayOnly ? 4 : 3}"><v>${parsed.getTime() / 86400000 + 25569 + (dayOnly ? 0 : 8 / 24)}</v></c>`;
              }
            }
            if (typeof value === "number" && Number.isFinite(value)) {
              const summaryLabel = String(row[0] ?? "");
              const style = summary
                ? ci > 0 &&
                  !/services|batches|products|counts|legacy|unit/i.test(
                    summaryLabel,
                  )
                  ? 2
                  : 0
                : /rate/i.test(label)
                  ? 5
                  : /₱|PHP|sales|amount|cost|share|commission|balance|receipts/i.test(
                        label,
                      )
                    ? 2
                    : /quantity|physical|available|expired|remaining|used|previous|initial|review/i.test(
                          label,
                        )
                      ? 6
                      : 0;
              return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(String(value ?? ""))}</t></is></c>`;
          })
          .join("")}</row>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData>${rows.length && !summary ? `<autoFilter ref="A1:${column(max - 1)}${rows.length}"/>` : ""}</worksheet>`;
}
const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="5"><numFmt numFmtId="164" formatCode="&quot;₱&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/><numFmt numFmtId="166" formatCode="yyyy-mm-dd"/><numFmt numFmtId="167" formatCode="0.00%"/><numFmt numFmtId="168" formatCode="#,##0.###"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF362044"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="168" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function downloadXlsx(
  filename: string,
  sheets: { name: string; rows: ReportCell[][] }[],
) {
  const names = sheets.map(
    (s, i) =>
      s.name.slice(0, 31).replace(/[\\/*?:\[\]]/g, "_") || `Sheet${i + 1}`,
  );
  const files = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((name, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    },
    { name: "xl/styles.xml", content: stylesXml },
    ...sheets.map((sheet, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: sheetXml(sheet.rows, sheet.name === "Summary"),
    })),
  ];
  const blob = new Blob([zip(files)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function pdfEscape(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("₱", "PHP ")
    .replace(/[^\x20-\x7e]/g, "?")
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}
export function downloadPdf(filename: string, title: string, lines: string[]) {
  const pageLines = 48,
    pages = Array.from(
      { length: Math.max(1, Math.ceil(lines.length / pageLines)) },
      (_, i) => lines.slice(i * pageLines, (i + 1) * pageLines),
    );
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 3 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  pages.forEach((page, i) => {
    const pageId = pageIds[i],
      contentId = pageId + 1;
    let content =
      "BT /F1 16 Tf 48 794 Td (BeautyCore) Tj 0 -24 Td /F1 13 Tf (" +
      pdfEscape(title) +
      ") Tj 0 -18 Td /F1 8 Tf (Generated: " +
      pdfEscape(
        new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" }),
      ) +
      ") Tj ET\n";
    for (let n = 0; n < page.length; n++)
      content += `BT /F1 8 Tf 48 ${726 - n * 14} Td (${pdfEscape(page[n])}) Tj ET\n`;
    content += `BT /F1 8 Tf 480 28 Td (Page ${i + 1} of ${pages.length}) Tj ET`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] =
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  let pdf = "%PDF-1.4\n",
    offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objects.length; i++)
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const blob = new Blob([pdf], { type: "application/pdf" }),
    url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type ReportTable = {
  title: string;
  columns: string[];
  rows: ReportCell[][];
};
export type PrintableReport = {
  title: string;
  metadata: string[];
  summary: ReportCell[][];
  tables: ReportTable[];
};
const reportText = (value: ReportCell) =>
  value == null
    ? "Not recorded"
    : value instanceof Date
      ? value.toLocaleString("en-PH", { timeZone: "Asia/Manila" })
      : String(value);
function formattedReportCell(value: ReportCell, column: string, label = "") {
  if (typeof value !== "number") return reportText(value);
  if (/rate/i.test(column) || (column === "Value" && /rate/i.test(label)))
    return new Intl.NumberFormat("en-PH", {
      style: "percent",
      maximumFractionDigits: 2,
    }).format(value);
  if (
    /₱|PHP|sales|amount|cost|share|commission|balance|receipts/i.test(column) ||
    (column === "Value" &&
      /sales|discount|share|commission|payment|balance|expenses/i.test(label))
  )
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
    }).format(value);
  return new Intl.NumberFormat("en-PH", { maximumFractionDigits: 3 }).format(
    value,
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
/** Print a dedicated report document so navigation and private forms never enter the printout. */
export function printReport(report: PrintableReport) {
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "Report print preview");
  frame.style.cssText =
    "position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;";
  document.body.append(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    throw Error("Print preview is unavailable.");
  }
  const table = (headers: string[], rows: ReportCell[][]) =>
    `<table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td>${escapeHtml(formattedReportCell(c, headers[i], String(r[0] ?? "")))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  doc.open();
  doc.write(
    `<!doctype html><html><head><title>${escapeHtml(report.title)}</title><style>@page{size:A4 landscape;margin:12mm}body{font:10px Arial;color:#251d35}header{display:flex;gap:16px;align-items:center}header img{width:90px}h1{font-size:20px}table{border-collapse:collapse;width:100%;margin:12px 0;table-layout:fixed}td,th{border:1px solid #ccc;padding:5px;overflow-wrap:anywhere;text-align:left}th{background:#eee}thead{display:table-header-group}tr{break-inside:avoid}p{font-size:10px}h2{break-after:avoid}</style></head><body><header><img src="${location.origin}/brand/andreas-logo.png" alt="Andrea's salon"><div><strong>BeautyCore</strong><h1>${escapeHtml(report.title)}</h1></div></header>${report.metadata.map((v) => `<p>${escapeHtml(v)}</p>`).join("")}${table(["Summary", "Value"], report.summary)}${report.tables.map((t) => `<h2>${escapeHtml(t.title)}</h2>${table(t.columns, t.rows)}${t.rows.length ? "" : "<p>No records for this period.</p>"}`).join("")}</body></html>`,
  );
  doc.close();
  const ready = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };
  Promise.all(
    [...doc.images].map((img) => img.decode().catch(() => undefined)),
  ).then(ready);
  frame.contentWindow?.addEventListener("afterprint", () => frame.remove(), {
    once: true,
  });
}

/** Render tables using browser fonts (including the peso sign) and the existing salon logo. */
export async function downloadReportPdf(
  filename: string,
  report: PrintableReport,
) {
  const width = 842,
    height = 595,
    margin = 32,
    bodyWidth = width - margin * 2;
  const pages: HTMLCanvasElement[] = [];
  let canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    y = 0;
  const logo = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/andreas-logo.png";
  });
  const wrap = (value: string, maxWidth: number) => {
    const out: string[] = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const token of paragraph.match(/\S+|\s+/g) ?? [""]) {
        if (line && ctx.measureText(line + token).width > maxWidth) {
          out.push(line.trimEnd());
          line = "";
        }
        for (const char of token) {
          if (line && ctx.measureText(line + char).width > maxWidth) {
            out.push(line.trimEnd());
            line = "";
          }
          if (line || char.trim()) line += char;
        }
      }
      out.push(line.trimEnd());
    }
    return out;
  };
  const newPage = () => {
    canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext("2d");
    if (!context) throw Error("PDF rendering unavailable.");
    ctx = context;
    ctx.scale(2, 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#21162f";
    ctx.fillRect(0, 0, width, 68);
    if (logo) {
      const w = Math.min(76, (logo.width / Math.max(logo.height, 1)) * 45);
      ctx.drawImage(logo, margin, 11, w, 45);
    }
    ctx.fillStyle = "#f6dba9";
    ctx.font = "bold 17px Arial";
    ctx.fillText("BeautyCore", margin + 90, 27);
    ctx.fillStyle = "#ffffff";
    ctx.font = "12px Arial";
    ctx.fillText(report.title, margin + 90, 48);
    y = 84;
    pages.push(canvas);
  };
  const text = (value: string, size = 9) => {
    ctx.font = `${size}px Arial`;
    for (const line of wrap(value, bodyWidth)) {
      if (y > height - 35) newPage();
      ctx.fillStyle = "#21162f";
      ctx.fillText(line, margin, y);
      y += size + 4;
    }
  };
  newPage();
  for (const line of report.metadata) text(line, 8);
  y += 5;
  const drawTable = (table: ReportTable) => {
    const cols = table.columns.length;
    if (!cols) return;
    const colWidth = bodyWidth / cols;
    ctx.font = "8px Arial";
    const header = () => {
      if (y > height - 120) newPage();
      ctx.font = "bold 9px Arial";
      ctx.fillStyle = "#21162f";
      ctx.fillText(table.title, margin, y);
      y += 10;
      ctx.font = "bold 7px Arial";
      const labels = table.columns.map((c) => wrap(c, colWidth - 8));
      const h = Math.max(...labels.map((l) => l.length)) * 10 + 10;
      ctx.fillStyle = "#e8e0ee";
      ctx.fillRect(margin, y, bodyWidth, h);
      ctx.fillStyle = "#21162f";
      labels.forEach((lines, i) =>
        lines.forEach((line, j) =>
          ctx.fillText(line, margin + i * colWidth + 4, y + 10 + j * 10),
        ),
      );
      y += h;
      ctx.font = "8px Arial";
    };
    header();
    if (!table.rows.length) {
      y += 12;
      text("No records for this period.", 8);
      y += 12;
      return;
    }
    for (const row of table.rows) {
      ctx.font = "8px Arial";
      const cells = table.columns.map((_, i) =>
        wrap(
          formattedReportCell(row[i], table.columns[i], String(row[0] ?? "")),
          colWidth - 8,
        ),
      );
      let offset = 0;
      const lines = Math.max(...cells.map((c) => c.length), 1);
      while (offset < lines) {
        let available = Math.floor((height - 36 - y - 10) / 10);
        if (available < 2) {
          newPage();
          header();
          available = Math.floor((height - 36 - y - 10) / 10);
        }
        const count = Math.min(available, lines - offset),
          h = count * 10 + 10;
        ctx.strokeStyle = "#d1c8d8";
        ctx.lineWidth = 0.4;
        for (let i = 0; i < cols; i++) {
          ctx.strokeRect(margin + i * colWidth, y, colWidth, h);
          ctx.fillStyle = "#21162f";
          cells[i]
            .slice(offset, offset + count)
            .forEach((line, j) =>
              ctx.fillText(line, margin + i * colWidth + 4, y + 11 + j * 10),
            );
        }
        y += h;
        offset += count;
        if (offset < lines) {
          newPage();
          header();
        }
      }
    }
    y += 18;
  };
  drawTable({
    title: "Report summary",
    columns: ["Metric", "Value"],
    rows: report.summary,
  });
  for (const table of report.tables) drawTable(table);
  const binaries: Uint8Array[] = [];
  const add = (text: string) => encoder.encode(text);
  const objects: Uint8Array[] = [];
  const pageIds = pages.map((_, i) => 3 + i * 3);
  objects[1] = add("<< /Type /Catalog /Pages 2 0 R >>");
  objects[2] = add(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  );
  pages.forEach((page, i) => {
    const c = page.getContext("2d")!;
    c.fillStyle = "#62536f";
    c.font = "8px Arial";
    c.fillText(
      `Page ${i + 1} of ${pages.length} · Asia/Manila`,
      margin,
      height - 17,
    );
    const data = atob(page.toDataURL("image/jpeg", 0.92).split(",")[1]);
    const bytes = Uint8Array.from(data, (ch) => ch.charCodeAt(0));
    const pageId = pageIds[i],
      streamId = pageId + 1,
      imageId = pageId + 2;
    objects[pageId] = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im1 ${imageId} 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    const content = `q ${width} 0 0 ${height} 0 0 cm /Im1 Do Q`;
    objects[streamId] = add(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
    const prefix = add(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
      ),
      suffix = add("\nendstream");
    const image = new Uint8Array(prefix.length + bytes.length + suffix.length);
    image.set(prefix);
    image.set(bytes, prefix.length);
    image.set(suffix, prefix.length + bytes.length);
    objects[imageId] = image;
  });
  let length = 0;
  const push = (part: Uint8Array) => {
    binaries.push(part);
    length += part.length;
  };
  push(add("%PDF-1.4\n"));
  const offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = length;
    push(add(`${i} 0 obj\n`));
    push(objects[i]);
    push(add("\nendobj\n"));
  }
  const xref = length;
  push(add(`xref\n0 ${objects.length}\n0000000000 65535 f \n`));
  for (let i = 1; i < objects.length; i++)
    push(add(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`));
  push(
    add(
      `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`,
    ),
  );
  const result = new Uint8Array(length);
  let at = 0;
  for (const b of binaries) {
    result.set(b, at);
    at += b.length;
  }
  const blob = new Blob([result], { type: "application/pdf" }),
    url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
