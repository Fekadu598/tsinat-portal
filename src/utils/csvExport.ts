import type * as XLSXTypes from 'xlsx';

function escapeCell(value: string): string {
  const clean = (value ?? '').replace(/\r?\n/g, ' ');
  if (clean.includes(',') || clean.includes('"')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export function exportRowsToCsv(
  headers: string[],
  rows: string[][],
  filePrefix: string
): void {
  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((line) => line.map(escapeCell).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface ExcelSheetInput {
  sheetName: string;
  title: string;
  approvalLine?: string;
  headers: string[];
  rows: string[][];
}

function buildWorksheet(
  XLSX: typeof XLSXTypes,
  sheet: ExcelSheetInput
): XLSXTypes.WorkSheet {
  const today = new Date().toISOString().slice(0, 10);
  const aoa: string[][] = [
    [
      'የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል — ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት (አቃቂ ቃሊቲ)',
    ],
    [sheet.title],
    [
      sheet.approvalLine
        ? `ሁኔታ፦ ${sheet.approvalLine} · የወጣበት ቀን፦ ${today}`
        : `የወጣበት ቀን፦ ${today}`,
    ],
    [],
    sheet.headers,
    ...sheet.rows,
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const colCount = sheet.headers.length;
  const colWidths = Array.from({ length: colCount }, (_, colIdx) => {
    const headerLen = (sheet.headers[colIdx] || '').length;
    const maxCellLen = sheet.rows.reduce((max, row) => {
      const len = String(row[colIdx] ?? '').length;
      return len > max ? len : max;
    }, headerLen);
    return { wch: Math.min(Math.max(maxCellLen + 4, 12), 42) };
  });
  ws['!cols'] = colWidths;
  if (colCount > 1) {
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: colCount - 1 } },
    ];
  }
  return ws;
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet1';
}

export async function exportFormToExcel(
  sheet: ExcelSheetInput,
  filePrefix: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildWorksheet(XLSX, sheet);
  XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheet.sheetName));
  XLSX.writeFile(
    wb,
    `${filePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export async function exportAllFormsToExcel(
  sheets: ExcelSheetInput[],
  filePrefix: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  sheets.forEach((sheet, idx) => {
    const ws = buildWorksheet(XLSX, sheet);
    const name = sanitizeSheetName(sheet.sheetName || `ቅጽ_${idx + 1}`);
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  XLSX.writeFile(
    wb,
    `${filePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export async function exportFormTemplateToExcel(
  sheetName: string,
  headersWithoutIndex: string[],
  sampleRow: string[],
  filePrefix: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headersWithoutIndex, sampleRow]);
  ws['!cols'] = headersWithoutIndex.map((h, i) => ({
    wch: Math.min(Math.max(h.length, (sampleRow[i] || '').length) + 6, 36),
  }));
  XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheetName));
  XLSX.writeFile(wb, `${filePrefix}_template.xlsx`);
}

export async function parseSpreadsheetRows(
  file: File,
  expectedHeadersWithoutIndex: string[]
): Promise<string[][]> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const ws = wb.Sheets[firstSheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
  });
  if (aoa.length === 0) return [];

  // Locate header row if exported from this portal (which has 4 banner rows before headers)
  let startIdx = 0;
  let hasIndexColumn = false;
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const rowStrings = (aoa[i] || []).map((c) => String(c ?? '').trim());
    if (
      rowStrings[0] === 'ተ.ቁ' &&
      expectedHeadersWithoutIndex[0] &&
      rowStrings.includes(expectedHeadersWithoutIndex[0])
    ) {
      startIdx = i + 1;
      hasIndexColumn = true;
      break;
    }
    if (
      expectedHeadersWithoutIndex[0] &&
      rowStrings[0] === expectedHeadersWithoutIndex[0]
    ) {
      startIdx = i + 1;
      hasIndexColumn = false;
      break;
    }
  }

  const results: string[][] = [];
  for (let i = startIdx; i < aoa.length; i++) {
    const rawCells = (aoa[i] || []).map((c) => String(c ?? '').trim());
    const sliced = hasIndexColumn ? rawCells.slice(1) : rawCells;
    const trimmedToExpected = sliced.slice(0, expectedHeadersWithoutIndex.length);
    if (trimmedToExpected.some((val) => val.length > 0)) {
      results.push(trimmedToExpected);
    }
  }
  return results;
}
