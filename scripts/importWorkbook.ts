/**
 * Imports the official Forms 1–8 Excel workbook directly into the portal data
 * store and generates the deterministic server snapshot used by Vercel.
 *
 * Usage:
 *   npm run import:workbook
 *   npx tsx scripts/importWorkbook.ts "C:\path\to\workbook.xlsx" [--snapshot-only]
 *
 * Re-running is idempotent: deterministic member/form IDs prevent duplicates,
 * and user-created records / user-owned profile fields are never removed.
 */
import fs from 'fs';
import path from 'path';
import XLSX from 'xlsx';
import type { FamilyId } from '../server/types.ts';
import type {
  WorkbookForm5Row,
  WorkbookMemberRow,
  WorkbookSnapshot,
} from '../server/workbookImport.ts';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const IN_PROJECT_WORKBOOK = path.join(
  APP_DIR,
  'data',
  'tsinat_w12_forms_1_to_8_2026-12-12.xlsx'
);
const DOWNLOADS_WORKBOOK =
  'C:\\Users\\fekad\\Downloads\\tsinat_w12_forms_1_to_8_2026-12-12.xlsx';
const DEFAULT_WORKBOOK = fs.existsSync(IN_PROJECT_WORKBOOK)
  ? IN_PROJECT_WORKBOOK
  : DOWNLOADS_WORKBOOK;

const FAMILY_META: Array<{ id: FamilyId; nameAm: string; aliases: string[] }> = [
  { id: 1, nameAm: 'ሕዳሴ ቤተሰብ', aliases: ['ሕዳሴ'] },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', aliases: ['ብርሃን'] },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', aliases: ['አብርሆት'] },
  { id: 4, nameAm: 'የበኩር ልጅ ቤተሰብ', aliases: ['የበኩር', 'በኩር'] },
];

function clean(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}

function cleanEthnicity(value: string): string {
  const v = clean(value);
  return v === '-' || v === '' ? '-' : v;
}

function resolveFamily(sourceName: string): { id: FamilyId; nameAm: string } {
  const value = clean(sourceName);
  for (const fam of FAMILY_META) {
    if (fam.aliases.some((alias) => value.includes(alias))) {
      return { id: fam.id, nameAm: fam.nameAm };
    }
  }
  throw new Error(`Unknown family in workbook: ${sourceName}`);
}

function readSheetRows(
  wb: XLSX.WorkBook,
  sheetName: string
): Array<{ seq: number; cells: string[] }> {
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`Missing sheet: ${sheetName}`);
  const rows = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  }) as unknown[][];
  const headerIdx = rows.findIndex((r) => clean(r[0]) === 'ተ.ቁ');
  if (headerIdx < 0) throw new Error(`Missing column header row in sheet ${sheetName}`);
  const out: Array<{ seq: number; cells: string[] }> = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cells = (rows[i] ?? []).map((v) => clean(v));
    if (!/^\d+$/.test(cells[0] ?? '')) continue;
    out.push({ seq: Number(cells[0]), cells });
  }
  return out;
}

function pickDate(wb: XLSX.WorkBook): string {
  const ws = wb.Sheets['ቅጽ 6'];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false, raw: false }) as unknown[][];
  for (const row of rows.slice(0, 4)) {
    const text = row.map((v) => clean(v)).join(' ');
    const m = text.match(/(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  return new Date().toISOString().slice(0, 10);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const snapshotOnly = args.includes('--snapshot-only');
  const workbookPath = args.find((a) => !a.startsWith('--')) || DEFAULT_WORKBOOK;
  if (!fs.existsSync(workbookPath)) {
    throw new Error(`Workbook not found: ${workbookPath}`);
  }

  const wb = XLSX.readFile(workbookPath, { cellDates: false, raw: false });
  const f4a = readSheetRows(wb, 'ቅጽ 4ሀ');
  const f4b = readSheetRows(wb, 'ቅጽ 4ለ');
  const f6 = readSheetRows(wb, 'ቅጽ 6');
  const f5 = readSheetRows(wb, 'ቅጽ 5');

  if (f4a.length !== f4b.length || f4a.length !== f6.length || f4a.length === 0) {
    throw new Error(`Row count mismatch: 4ሀ=${f4a.length} 4ለ=${f4b.length} 6=${f6.length}`);
  }
  const bySeq = (list: Array<{ seq: number; cells: string[] }>) =>
    new Map(list.map((r) => [r.seq, r.cells]));
  const mapA = bySeq(f4a);
  const mapB = bySeq(f4b);
  const map6 = bySeq(f6);

  const memberRows: WorkbookMemberRow[] = [];
  for (const { seq, cells: a } of f4a) {
    const b = mapB.get(seq);
    const six = map6.get(seq);
    if (!b || !six) throw new Error(`Missing aligned row for sequence ${seq}`);
    const name = clean(a[1]);
    if (name !== clean(b[1]) || name !== clean(six[1])) {
      throw new Error(`Name mismatch at row ${seq}: ${name} / ${b[1]} / ${six[1]}`);
    }
    const family = resolveFamily(six[2]);
    if (resolveFamily(b[2]).id !== family.id) {
      throw new Error(`Family mismatch at row ${seq}: ${b[2]} / ${six[2]}`);
    }
    const paymentBirr = clean(six[8]).replace(/[^0-9.]/g, '');
    const paymentDisplay = clean(six[8]) || `${paymentBirr} ብር / ወር`;
    memberRows.push({
      seq,
      memberId: `mem_w12_${String(seq).padStart(3, '0')}`,
      nameAm: name,
      gender: clean(a[2]) === 'ሴ' ? 'ሴ' : 'ወ',
      ethnicityAm: cleanEthnicity(a[3]),
      educationLevel: clean(a[4]) || '-',
      educationType: clean(a[5]) || '-',
      workplace: clean(a[6]) || '-',
      responsibilityAm: clean(a[7]) || 'አባል',
      salary: clean(a[8]) || '-',
      membershipYear: clean(a[9]) || clean(six[5]) || '2013',
      familyId: family.id,
      familyNameAm: family.nameAm,
      sourceFamilyNameAm: clean(six[2]),
      memberStatus: clean(six[6]) === 'ዕጩ አባል' ? 'ዕጩ አባል' : 'ሙሉ አባል',
      phone: clean(six[9]) || clean(b[8]) || '-',
      address: clean(b[7]) || '-',
      salary4b: clean(b[4]) || '-',
      paymentPercent: clean(b[5]) || '-',
      paymentBirr: paymentBirr || '0',
      paymentDisplay,
      approval4a: clean(a[10]),
      approval4b: clean(b[9]),
      approval6: clean(six[10]),
    });
  }

  const form5Rows: WorkbookForm5Row[] = f5.map(({ seq, cells }) => ({
    seq,
    id: `f5_w12_${String(seq).padStart(3, '0')}`,
    leaderFullName: clean(cells[1]),
    unionResponsibility: clean(cells[2]),
    phone: clean(cells[3]) || '-',
    ethnicity: cleanEthnicity(cells[4]),
    meetingDayAndTime: clean(cells[5]),
    approvalStatusAm: clean(cells[6]),
  }));

  const emptySheets = wb.SheetNames.filter((name) => readSheetRows(wb, name).length === 0);
  const snapshot: WorkbookSnapshot = {
    sourceFile: path.basename(workbookPath),
    sourceDate: pickDate(wb),
    sheetNames: wb.SheetNames,
    emptySheets,
    memberRows,
    form5Rows,
  };

  const outFile = path.join(APP_DIR, 'server', 'data', 'workbookSnapshot.ts');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    `// Auto-generated from ${snapshot.sourceFile} by scripts/importWorkbook.ts.\n` +
      '// Do not edit by hand; re-run `npm run import:workbook` to refresh.\n' +
      "import type { WorkbookSnapshot } from '../workbookImport.ts';\n\n" +
      `export const WORKBOOK_SNAPSHOT: WorkbookSnapshot = ${JSON.stringify(snapshot, null, 2)};\n`,
    'utf8'
  );

  const byFamily = new Map<FamilyId, { count: number; total: number; paying: number }>();
  for (const row of memberRows) {
    const acc = byFamily.get(row.familyId) ?? { count: 0, total: 0, paying: 0 };
    acc.count++;
    const amount = Number(row.paymentBirr) || 0;
    acc.total += amount;
    if (amount > 0) acc.paying++;
    byFamily.set(row.familyId, acc);
  }
  let grandTotal = 0;
  console.log(`Workbook: ${snapshot.sourceFile} | sheets=${wb.SheetNames.length} | date=${snapshot.sourceDate}`);
  for (const fam of FAMILY_META) {
    const s = byFamily.get(fam.id) ?? { count: 0, total: 0, paying: 0 };
    grandTotal += s.total;
    console.log(`  ${fam.nameAm}: ${s.count} members, ${s.paying} contributing, ${s.total.toFixed(2)} ብር`);
  }
  console.log(`  TOTAL: ${memberRows.length} members, ${grandTotal.toFixed(2)} ብር/ወር`);
  console.log(`  Form 5 leadership: ${form5Rows.length} rows`);
  console.log(`  Empty template sheets: ${emptySheets.join(', ') || '(none)'}`);
  console.log(`  Snapshot written: ${path.relative(APP_DIR, outFile)}`);

  if (snapshotOnly) return;

  // Apply to the active store (local disk or Postgres when POSTGRES_URL is set).
  await import('../server/env.ts');
  const { ensureStoreReady, mutateDatabase, isPostgresStore } = await import('../server/store.ts');
  const { applyWorkbookImport } = await import('../server/workbookImport.ts');
  const before = await ensureStoreReady();
  console.log(`  Active store: ${isPostgresStore() ? 'postgres' : 'local'}`);
  const changed = await mutateDatabase((db) => applyWorkbookImport(db));
  const after = await ensureStoreReady();
  const famTotals = FAMILY_META.map((fam) => ({
    name: fam.nameAm,
    members: after.members.filter((m) => Number(m.familyId) === fam.id).length,
    birr: after.members
      .filter((m) => Number(m.familyId) === fam.id)
      .reduce((sum, m) => sum + (Number(m.monthlyContributionBirr) || 0), 0),
  }));
  console.log(`  Store changed: ${changed} | members=${after.members.length} form4=${(after.forms as any).form4.length} form5=${(after.forms as any).form5.length} form6=${(after.forms as any).form6.length}`);
  console.log(`  Store totals: ${famTotals.map((f) => `${f.name}=${f.members}/${f.birr.toFixed(2)}`).join(' | ')}`);
  console.log(`  Store grand total: ${famTotals.reduce((s, f) => s + f.birr, 0).toFixed(2)} ብር/ወር`);
  void before;
}

main().catch((err) => {
  console.error('Workbook import failed:', err);
  process.exitCode = 1;
});
