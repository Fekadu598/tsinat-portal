import { WORKBOOK_SNAPSHOT } from './data/workbookSnapshot.ts';
import type { FamilyId, PortalDatabase } from './types.ts';

export interface WorkbookMemberRow {
  seq: number;
  memberId: string;
  nameAm: string;
  gender: 'ሴ' | 'ወ';
  ethnicityAm: string;
  educationLevel: string;
  educationType: string;
  workplace: string;
  responsibilityAm: string;
  salary: string;
  membershipYear: string;
  familyId: FamilyId;
  familyNameAm: string;
  sourceFamilyNameAm: string;
  memberStatus: 'ሙሉ አባል' | 'ዕጩ አባል';
  phone: string;
  address: string;
  salary4b: string;
  paymentPercent: string;
  paymentBirr: string;
  paymentDisplay: string;
  approval4a: string;
  approval4b: string;
  approval6: string;
}

export interface WorkbookForm5Row {
  seq: number;
  id: string;
  leaderFullName: string;
  unionResponsibility: string;
  phone: string;
  ethnicity: string;
  meetingDayAndTime: string;
  approvalStatusAm: string;
}

export interface WorkbookSnapshot {
  sourceFile: string;
  sourceDate: string;
  sheetNames: string[];
  emptySheets: string[];
  memberRows: WorkbookMemberRow[];
  form5Rows: WorkbookForm5Row[];
}

export const WORKBOOK_APPROVER_AM = 'ተመስጌን ተስፋዬ አየነው';

export function getWorkbookSnapshot(): WorkbookSnapshot {
  return WORKBOOK_SNAPSHOT;
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}

/**
 * Idempotently merges the authoritative workbook snapshot into the portal
 * database. Imported records use deterministic IDs so re-running the import
 * never creates duplicates. Existing user-owned fields (avatar, personal plan,
 * email, role, status) and any user-created records are preserved.
 *
 * Returns true when the database changed.
 */
export function applyWorkbookImport(db: PortalDatabase): boolean {
  let changed = false;
  const rows = WORKBOOK_SNAPSHOT.memberRows;
  if (!rows.length) return false;

  if (!Array.isArray(db.members)) {
    db.members = [];
    changed = true;
  }
  const forms = db.forms as unknown as Record<string, Array<Record<string, unknown>>>;
  for (const key of ['form1', 'form2', 'form3', 'form4', 'form5', 'form6', 'form7', 'form8']) {
    if (!Array.isArray(forms[key])) {
      forms[key] = [];
      changed = true;
    }
  }

  const memberById = new Map<string, Record<string, unknown>>();
  for (const m of db.members as Array<Record<string, unknown>>) {
    if (m?.id) memberById.set(String(m.id), m);
  }
  const form4ById = new Map<string, Record<string, unknown>>();
  for (const r of forms.form4) {
    if (r?.id) form4ById.set(String(r.id), r);
  }
  const form6ById = new Map<string, Record<string, unknown>>();
  for (const r of forms.form6) {
    if (r?.id) form6ById.set(String(r.id), r);
  }

  for (const row of rows) {
    const existing = memberById.get(row.memberId);
    const contribution = Number(String(row.paymentBirr).replace(/[^0-9.]/g, '')) || 0;
    const desiredMember: Record<string, unknown> = {
      id: row.memberId,
      memberCode: `ወ12-F${row.familyId}-${String(row.seq).padStart(3, '0')}`,
      nameEn: row.nameAm,
      nameAm: row.nameAm,
      email: typeof existing?.email === 'string' ? existing.email : '',
      phone: row.phone,
      role: typeof existing?.role === 'string' ? existing.role : 'MEMBER',
      familyId: row.familyId,
      sector: typeof existing?.sector === 'string' ? existing.sector : 'Organization',
      occupationEn: row.responsibilityAm,
      occupationAm: row.responsibilityAm,
      joinedDate: `${row.membershipYear || '2013'}-01-01`,
      membershipYear: row.membershipYear || '2013',
      monthlyContributionBirr: contribution,
      status: typeof existing?.status === 'string' ? existing.status : 'Active',
      stewardStatus: typeof existing?.stewardStatus === 'string' ? existing.stewardStatus : 'NONE',
      avatarUrl: typeof existing?.avatarUrl === 'string' ? existing.avatarUrl : undefined,
      personalPlan: typeof existing?.personalPlan === 'string' ? existing.personalPlan : undefined,
      gender: row.gender,
      ethnicityAm: row.ethnicityAm,
      orgResponsibilityAm: row.responsibilityAm,
      memberStatus: row.memberStatus,
      approvalStatusAm: row.approval6,
      sourceApproval4aAm: row.approval4a,
      sourceApproval4bAm: row.approval4b,
      sourceFamilyNameAm: row.sourceFamilyNameAm,
      sourceRowNumber: row.seq,
      isForm5UnionMember: false,
    };

    if (!existing) {
      db.members.push(desiredMember as any);
      memberById.set(row.memberId, desiredMember);
      changed = true;
    } else {
      const before = JSON.stringify(existing);
      Object.assign(existing, desiredMember);
      if (JSON.stringify(existing) !== before) changed = true;
    }

    const form4Data: Record<string, unknown> = {
      id: `f4_${row.memberId}`,
      index: String(row.seq),
      name: row.nameAm,
      fatherName: '',
      grandfatherName: '',
      phone: row.phone,
      gender: row.gender,
      ethnicity: row.ethnicityAm,
      educationLevel: row.educationLevel,
      educationType: row.educationType,
      workplace: row.workplace,
      responsibility: row.responsibilityAm,
      salary: row.salary,
      partyFeeBirr: row.paymentBirr,
      partyFeePercent: row.paymentPercent,
      membershipYear: row.membershipYear,
      familyId: row.familyId,
      familyName: row.familyNameAm,
      memberId: row.memberId,
      sourceRowNumber: row.seq,
      sourceApprovalStatusAm: row.approval4a,
      rowStatus: 'APPROVED',
      approvedBy: WORKBOOK_APPROVER_AM,
      approvedDate: WORKBOOK_SNAPSHOT.sourceDate,
    };
    const existingF4 = form4ById.get(`f4_${row.memberId}`);
    if (!existingF4) {
      forms.form4.push(form4Data);
      form4ById.set(form4Data.id as string, form4Data);
      changed = true;
    } else {
      const before = JSON.stringify(existingF4);
      Object.assign(existingF4, form4Data);
      if (JSON.stringify(existingF4) !== before) changed = true;
    }

    const form6Data: Record<string, unknown> = {
      id: `f6_${row.memberId}`,
      fullName: row.nameAm,
      familyName: row.familyNameAm,
      gender: row.gender,
      ethnicity: row.ethnicityAm,
      membershipYear: row.membershipYear,
      memberStatus: row.memberStatus,
      orgResponsibility: row.responsibilityAm,
      paymentDisplay: row.paymentDisplay,
      phone: row.phone,
      familyId: row.familyId,
      memberId: row.memberId,
      sourceRowNumber: row.seq,
      sourceFamilyNameAm: row.sourceFamilyNameAm,
      approvalStatusAm: row.approval6,
      rowStatus: 'APPROVED',
      approvedBy: WORKBOOK_APPROVER_AM,
      approvedDate: WORKBOOK_SNAPSHOT.sourceDate,
    };
    const existingF6 = form6ById.get(`f6_${row.memberId}`);
    if (!existingF6) {
      forms.form6.push(form6Data);
      form6ById.set(form6Data.id as string, form6Data);
      changed = true;
    } else {
      const before = JSON.stringify(existingF6);
      Object.assign(existingF6, form6Data);
      if (JSON.stringify(existingF6) !== before) changed = true;
    }
  }

  const form5ById = new Map<string, Record<string, unknown>>();
  for (const r of forms.form5) {
    if (r?.id) form5ById.set(String(r.id), r);
  }
  for (const row of WORKBOOK_SNAPSHOT.form5Rows) {
    const approved = row.approvalStatusAm.includes('የጸደቀ');
    const form5Data: Record<string, unknown> = {
      id: row.id,
      leaderFullName: row.leaderFullName,
      unionResponsibility: row.unionResponsibility,
      phone: row.phone,
      ethnicity: row.ethnicity,
      meetingDayAndTime: row.meetingDayAndTime,
      approvalStatusAm: row.approvalStatusAm,
      rowStatus: approved ? 'APPROVED' : 'PENDING',
      approvedBy: approved ? 'ፍቃዱ ጥጉ ቦኩ' : undefined,
      approvedDate: approved ? WORKBOOK_SNAPSHOT.sourceDate : undefined,
    };
    const existingF5 = form5ById.get(row.id);
    if (!existingF5) {
      forms.form5.push(form5Data);
      form5ById.set(row.id, form5Data);
      changed = true;
    } else {
      const before = JSON.stringify(existingF5);
      Object.assign(existingF5, form5Data);
      if (JSON.stringify(existingF5) !== before) changed = true;
    }
  }

  // Link canonical login accounts to their corresponding roster record where a
  // clean match exists, so AccountProfile shows the real leader/member details.
  const byName = new Map<string, Record<string, unknown>>();
  for (const m of db.members as Array<Record<string, unknown>>) {
    const name = normalizeText(m.nameAm);
    if (name && !byName.has(name)) byName.set(name, m);
  }
  const accountLinks: Record<string, string | undefined> = {
    'acc-chair': byName.get(WORKBOOK_APPROVER_AM)?.id as string | undefined,
    'acc-coord-org': byName.get('እቴነሽ ገመዳ ሮባ')?.id as string | undefined,
    'acc-coord-fin': byName.get('ደስታ ጴጥሮስ ሊራንሶ')?.id as string | undefined,
    'acc-fam-1': rows.find((r) => r.familyId === 1 && r.responsibilityAm === 'ሰብሳቢ')?.memberId,
    'acc-fam-2': rows.find((r) => r.familyId === 2 && r.responsibilityAm === 'ሰብሳቢ')?.memberId,
    'acc-fam-3': rows.find((r) => r.familyId === 3 && r.responsibilityAm === 'ሰብሳቢ')?.memberId,
    'acc-fam-4': rows.find((r) => r.familyId === 4 && r.responsibilityAm === 'ሰብሳቢ')?.memberId,
  };
  for (const account of db.accounts ?? []) {
    const linked = accountLinks[account.id];
    if (linked && account.memberId !== linked) {
      account.memberId = linked;
      changed = true;
    }
  }

  if (db.formApprovals) {
    const approvals = db.formApprovals as Record<string, unknown>;
    const approval = {
      approved: true,
      approvedBy: WORKBOOK_APPROVER_AM,
      approvedDate: WORKBOOK_SNAPSHOT.sourceDate,
    };
    if (!approvals.form4) {
      approvals.form4 = approval;
      changed = true;
    }
    if (!approvals.form5) {
      approvals.form5 = { ...approval, approved: false };
      changed = true;
    }
  }

  return changed;
}
