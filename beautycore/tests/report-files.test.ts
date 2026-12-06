import test from "node:test";
import assert from "node:assert/strict";
import { downloadPdf, downloadXlsx } from "../lib/business/report-files";

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const originalDocument = globalThis.document;
let saved: { blob: Blob; filename: string } | undefined;

test.before(() => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: (blob: Blob) => {
      saved = { blob, filename: "" };
      return "blob:test";
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        href: "",
        set download(value: string) {
          if (saved) saved.filename = value;
        },
        click: () => undefined,
      }),
    },
  });
});
test.after(() => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: originalCreateObjectURL,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: originalRevokeObjectURL,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: originalDocument,
  });
});

test("PDF export produces a paginated PDF with report title and page numbers", async () => {
  downloadPdf(
    "earnings.pdf",
    "Earnings report",
    Array.from({ length: 50 }, (_, i) => `Service ${i + 1}: PHP 300.00`),
  );
  assert.equal(saved?.filename, "earnings.pdf");
  assert.equal(saved?.blob.type, "application/pdf");
  const pdf = await saved!.blob.text();
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.includes("Earnings report"));
  assert.ok(pdf.includes("Page 1 of 2"));
  assert.ok(pdf.includes("Page 2 of 2"));
});

test("Excel export produces an XLSX archive with worksheet data and numeric cells", async () => {
  downloadXlsx("inventory.xlsx", [
    {
      name: "Summary",
      rows: [
        ["Quantity", "Value"],
        [12.5, 300.25],
      ],
    },
  ]);
  assert.equal(saved?.filename, "inventory.xlsx");
  assert.equal(
    saved?.blob.type,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  const bytes = new Uint8Array(await saved!.blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const archiveText = new TextDecoder().decode(bytes);
  assert.ok(archiveText.includes("xl/workbook.xml"));
  assert.ok(archiveText.includes("xl/worksheets/sheet1.xml"));
  assert.ok(archiveText.includes("<v>12.5</v>"));
  assert.ok(archiveText.includes("<v>300.25</v>"));
});

test("print uses a separate document with only the selected report and its actual totals", async () => {
  const previousDocument = globalThis.document,
    previousLocation = globalThis.location;
  let written = "",
    printed = false;
  const doc = {
    open() {},
    write(value: string) {
      written = value;
    },
    close() {},
    images: [],
  };
  const frame = {
    setAttribute() {},
    style: { cssText: "" },
    contentDocument: doc,
    contentWindow: {
      focus() {},
      print() {
        printed = true;
      },
      addEventListener() {},
    },
    remove() {},
  };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => frame, body: { append() {} } },
  });
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://localhost:3000" },
  });
  try {
    const { printReport } = await import("../lib/business/report-files");
    printReport({
      title: "My earnings",
      metadata: ["2026-12-06 · Asia/Manila"],
      summary: [["Commission (PHP)", 299.7]],
      tables: [
        {
          title: "Eligible services",
          columns: ["Service", "Commission (PHP)"],
          rows: [["Haircut", 299.7]],
        },
      ],
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(printed, true);
    assert.ok(written.includes("Haircut"));
    assert.ok(written.includes("299.70"));
    assert.ok(written.includes("andreas-logo.png"));
    assert.ok(!written.includes("Save pricing"));
  } finally {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: previousDocument,
    });
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: previousLocation,
    });
  }
});
