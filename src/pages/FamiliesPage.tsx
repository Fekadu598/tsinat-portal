import { useI18n } from '../i18n/I18nContext';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Lock,
  LogIn,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PDFViewer } from '../components/common/PDFViewer';
import { useApp } from '../context/AppContext';
import { HIBRET_FAMILIES_META } from '../data/hibretUiMetadata';
import type { FamilyId, FamilyMeetingMinute, HibretDocument, MemberProfile } from '../types';
import { exportRowsToCsv } from '../utils/csvExport';
import { buildApiUrl, fetchAuthorizedFileBlobUrl, getAuthToken } from '../services/apiClient';
import { createSamplePdfDataUri, isSafeDocumentUrl } from '../utils/pdfGenerator';
import { notifyError, notifySuccess } from '../utils/feedback';
import { formatBirr, formatBirrAmount, withYePrefix } from '../utils/format';

interface FamiliesPageProps {
  onOpenAuth: () => void;
}

export const FamiliesPage: React.FC<FamiliesPageProps> = ({ onOpenAuth }) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    isSupervisor,
    members,
    familyActivities,
    familyMeetingMinutes,
    documents,
    todayDate,
    uploadFileToServer,
    uploadFamilyMeetingMinute,
    reviewFamilyMeetingMinute,
    deleteFamilyMeetingMinute,
    addFamilyMember,
    updateFamilyMember,
    deleteFamilyMember,
    addFamilyActivity,
    deleteFamilyActivity,
    addDocument,
    approveDocument,
    deleteDocument,
    refreshWorkspace,
  } = useApp();

  const [selectedFamilyId, setSelectedFamilyId] = useState<FamilyId>(1);
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'ወ' | 'ሴ'>('ALL');
  const [activitySearch, setActivitySearch] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState<
    'ALL' | 'APPROVED' | 'PENDING'
  >('ALL');
  const [previewDoc, setPreviewDoc] = useState<HibretDocument | null>(null);

  // Add Member Modal
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mGender, setMGender] = useState<'ወ' | 'ሴ'>('ወ');
  const [mEthnicity, setMEthnicity] = useState('');
  const [mResp, setMResp] = useState('አባል');
  const [mBirr, setMBirr] = useState('54.28');
  const [mPhone, setMPhone] = useState('');
  const [mYear, setMYear] = useState('2018');

  // Edit Member Modal
  const [editingMember, setEditingMember] = useState<MemberProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editResp, setEditResp] = useState('');
  const [editBirr, setEditBirr] = useState('');

  // Add Family Activity Modal
  const [actModalOpen, setActModalOpen] = useState(false);
  const [actTitle, setActTitle] = useState('');
  const [actType, setActType] = useState('ሳምንታዊ ውይይት');
  const [actDate, setActDate] = useState(todayDate);
  const [actLocation, setActLocation] = useState('');
  const [actAttendees, setActAttendees] = useState('30');
  const [actNotes, setActNotes] = useState('');

  // Upload Family Document Modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCode, setDocCode] = useState('');
  const [docSummary, setDocSummary] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  // Family meeting minutes (1-12)
  const [minuteModalOpen, setMinuteModalOpen] = useState(false);
  const [minuteSlot, setMinuteSlot] = useState<number>(1);
  const [minuteDate, setMinuteDate] = useState(todayDate);
  const [minuteTopic, setMinuteTopic] = useState('');
  const [minuteAttendance, setMinuteAttendance] = useState('');
  const [minuteComposition, setMinuteComposition] = useState('');
  const [minuteFile, setMinuteFile] = useState<File | null>(null);
  const [minuteUploading, setMinuteUploading] = useState(false);
  const [minuteSyncing, setMinuteSyncing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isFamilyChair = currentAccount?.role === 'FAMILY_CHAIR';
  const isMember = currentAccount?.role === 'MEMBER';
  const canManageFamily = isSupervisor || isFamilyChair;
  const canAccessFamilies = isSupervisor || isFamilyChair || isMember;

  const activeFamilyId: FamilyId = useMemo(() => {
    if ((isFamilyChair || isMember) && currentAccount?.familyId) {
      return currentAccount.familyId;
    }
    return selectedFamilyId;
  }, [isFamilyChair, isMember, currentAccount, selectedFamilyId]);
  const activeFamilyChair =
    isFamilyChair && currentAccount?.familyId === activeFamilyId
      ? currentAccount
      : undefined;

  const activeFamilyMeta = useMemo(
    () =>
      HIBRET_FAMILIES_META.find((f) => f.id === activeFamilyId) ??
      HIBRET_FAMILIES_META[0],
    [activeFamilyId]
  );

  const familyMembersTotal = useMemo(
    () => members.filter((m: any) => m.familyId === activeFamilyId),
    [members, activeFamilyId]
  );

  const familyMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyMembersTotal.filter((m) => {
      if (genderFilter !== 'ALL' && m.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        m.nameAm.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        (m.orgResponsibilityAm ?? '').toLowerCase().includes(q) ||
        (m.ethnicityAm ?? '').toLowerCase().includes(q)
      );
    });
  }, [familyMembersTotal, genderFilter, search]);

  const familyActivitiesTotal = useMemo(
    () => familyActivities.filter((a) => a.familyId === activeFamilyId),
    [familyActivities, activeFamilyId]
  );

  const familyActivitiesList = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    if (!q) return familyActivitiesTotal;
    return familyActivitiesTotal.filter((a) =>
      `${a.titleAm} ${a.activityTypeAm} ${a.locationAm} ${a.notesAm} ${a.date}`
        .toLowerCase()
        .includes(q)
    );
  }, [familyActivitiesTotal, activitySearch]);

  const familyDocsTotal = useMemo(
    () =>
      documents.filter(
        (d) => d.scope === 'FAMILY' && d.familyId === activeFamilyId
      ),
    [documents, activeFamilyId]
  );

  const familyDocsList = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return familyDocsTotal.filter((d) => {
      if (docStatusFilter !== 'ALL' && d.status !== docStatusFilter) {
        return false;
      }
      if (!q) return true;
      return `${d.titleAm} ${d.docCode} ${d.summaryAm} ${d.submittedBy} ${d.date}`
        .toLowerCase()
        .includes(q);
    });
  }, [familyDocsTotal, docStatusFilter, docSearch]);

  const ownMemberRecord = useMemo(() => {
    if (!currentAccount) return undefined;
    if (currentAccount.memberId) {
      const byId = familyMembersTotal.find(
        (m) => m.id === currentAccount.memberId
      );
      if (byId) return byId;
    }
    const norm = currentAccount.fullNameAm.trim().replace(/\s+/g, ' ');
    return familyMembersTotal.find(
      (m) => m.nameAm.trim().replace(/\s+/g, ' ') === norm
    );
  }, [currentAccount, familyMembersTotal]);

  if (!canAccessFamilies) {
    return (
      <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-8 sm:p-10 text-center space-y-4 shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary-soft dark:bg-brand-primary/20 text-brand-primary dark:text-brand-primary-light">
          <Lock className="h-6 w-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h1 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የቤተሰቦች ማህደር — የተገደበ መዳረሻ")}
          </h1>
          <p className="text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
            {currentAccount
              ? translateUi("ይህ ክፍል ለሕብረቱ ዋና/ምክትል ሰብሳቢዎች፣ ለ4ቱ ቤተሰቦች ሰብሳቢዎች እና ለየቤተሰቡ አባላት ብቻ የተዘጋጀ ነው።")
              : translateUi("የቤተሰብዎን አባላት እና እንቅስቃሴዎች ለማየት በግል አባል መለያዎ ወይም በአመራር መለያዎ ይግቡ።")}
          </p>
        </div>
        {!currentAccount && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>{translateUi("ግባ")}</span>
          </button>
        )}
      </div>
    );
  }

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim() || submitting) return;
    setSubmitting(true);
    try {
      await addFamilyMember({
        familyId: activeFamilyId,
        nameAm: mName.trim(),
        gender: mGender,
        ethnicityAm: mEthnicity.trim() || '-',
        orgResponsibilityAm: mResp.trim() || 'አባል',
        monthlyContributionBirr: Number(mBirr) || 54.28,
        phone: mPhone.trim() || '-',
        joinedYear: mYear.trim() || '2018',
      });
      notifySuccess(translateUi("አዲሱ የቤተሰብ አባል በተሳካ ሁኔታ ተመዝግቧል።"));
      setMName('');
      setMEthnicity('');
      setMResp('አባል');
      setMPhone('');
      setAddMemberOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("አባሉን መመዝገብ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (m: MemberProfile) => {
    setEditingMember(m);
    setEditName(m.nameAm);
    setEditPhone(m.phone);
    setEditResp(m.orgResponsibilityAm ?? 'አባል');
    setEditBirr(String(m.monthlyContributionBirr ?? 54.28));
  };

  const handleEditMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || submitting) return;
    setSubmitting(true);
    try {
      await updateFamilyMember(editingMember.id, {
        nameAm: editName.trim() || editingMember.nameAm,
        phone: editPhone.trim() || '-',
        orgResponsibilityAm: editResp.trim() || 'አባል',
        occupationAm: editResp.trim() || 'አባል',
        monthlyContributionBirr: Number(editBirr) || 0,
      });
      notifySuccess(translateUi("የአባሉ መረጃ በተሳካ ሁኔታ ተዘምኗል።"));
      setEditingMember(null);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("የአባሉን መረጃ ማዘመን አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !actTitle.trim() || submitting) return;
    setSubmitting(true);
    try {
      await addFamilyActivity({
        familyId: activeFamilyId,
        titleAm: actTitle.trim(),
        activityTypeAm: actType.trim() || 'የቤተሰብ እንቅስቃሴ',
        date: actDate,
        locationAm: actLocation.trim() || activeFamilyMeta.meetingPlaceAm,
        attendeesCount: Math.max(0, Number(actAttendees) || 0),
        notesAm: actNotes.trim() || actTitle.trim(),
      });
      notifySuccess(translateUi("የቤተሰብ እንቅስቃሴው በተሳካ ሁኔታ ተመዝግቧል።"));
      setActTitle('');
      setActLocation('');
      setActNotes('');
      setActModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("እንቅስቃሴውን መመዝገብ አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDocFile = async (file?: File) => {
    if (!file) return;
    setUploadingFile(true);
    try {
      const uploaded = await uploadFileToServer(file, { allowAnyType: true });
      setDocFileUrl(uploaded.url);
      setDocFileName(uploaded.fileName);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleAddDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount || !docTitle.trim() || uploadingFile || submitting) return;
    setSubmitting(true);
    try {
      const code =
        docCode.trim() ||
        `ወ12/ቤ${activeFamilyId}/${String(documents.length + 1).padStart(3, '0')}/2018`;
      const resolvedUrl =
        docFileUrl && isSafeDocumentUrl(docFileUrl)
          ? docFileUrl
          : createSamplePdfDataUri(
              `${activeFamilyMeta.nameAm} - ${code}`,
              `${docTitle.trim()} | ${todayDate}`,
              [docSummary.trim() || docTitle.trim()]
            );

      await addDocument({
        docCode: code,
        titleAm: docTitle.trim(),
        category: 'ቃለ-ጉባኤዎች',
        scope: 'FAMILY',
        familyId: activeFamilyId,
        summaryAm: docSummary.trim() || docTitle.trim(),
        fileUrl: resolvedUrl,
        fileName: docFileName || `${code.replace(/\//g, '_')}.pdf`,
      });
      notifySuccess(translateUi("ሰነዱ በተሳካ ሁኔታ ተጭኗል።"));
      setDocTitle('');
      setDocCode('');
      setDocSummary('');
      setDocFileUrl('');
      setDocFileName('');
      setDocModalOpen(false);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : translateUi("ሰነዱን መጫን አልተቻለም።")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const GHOST_MINUTE_SLOTS_KEY = 'tsinat_hidase_minute_ghost_ids_v1';
  const HIDASE_GHOST_FAMILY_ID: FamilyId = 1;
  const HIDASE_GHOST_SLOTS = new Set([1, 2, 3]);
  const [dismissedGhostMinuteIds, setDismissedGhostMinuteIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(GHOST_MINUTE_SLOTS_KEY) ?? localStorage.getItem(GHOST_MINUTE_SLOTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [minuteBusyById, setMinuteBusyById] = useState<Record<string, boolean>>({});

  const setMinuteBusy = (id: string, busy: boolean) => {
    setMinuteBusyById((prev) => {
      if (busy) return { ...prev, [id]: true };
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const markGhostMinuteDismissed = (id: string) => {
    setDismissedGhostMinuteIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try { sessionStorage.setItem(GHOST_MINUTE_SLOTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      try { localStorage.setItem(GHOST_MINUTE_SLOTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const clearDismissedGhostMinutes = () => {
    setDismissedGhostMinuteIds([]);
    try { sessionStorage.removeItem(GHOST_MINUTE_SLOTS_KEY); } catch { /* ignore */ }
    try { localStorage.removeItem(GHOST_MINUTE_SLOTS_KEY); } catch { /* ignore */ }
  };

  const isHidaseGhostCandidate = (m: any) =>
    m && m.familyId === HIDASE_GHOST_FAMILY_ID && HIDASE_GHOST_SLOTS.has(Number(m.slot));

  const isKnownGhostMinute = (m: any) =>
    Boolean(m && (dismissedGhostMinuteIds.includes(m.id) || (isHidaseGhostCandidate(m) && !m.fileUrl)));

  const getVisibleFamilyMeetingMinutes = (familyId: FamilyId) =>
    (familyMeetingMinutes || []).filter((m: any) => {
      if (m.familyId !== familyId) return false;
      if (isKnownGhostMinute(m)) return false;
      return true;
    });

  // Hidase slots 1-3: DB/files may already be gone, but stale UI records can linger in workspace state.
  // When the server no longer returns a record for a slot, clear any stale local dismissal/cache for it.
  useEffect(() => {
    if (activeFamilyId !== HIDASE_GHOST_FAMILY_ID) return;
    const hidaseMinutes = (familyMeetingMinutes || []).filter((m: any) => m.familyId === HIDASE_GHOST_FAMILY_ID);
    const presentIds = new Set(hidaseMinutes.map((m: any) => m.id));
    const presentSlots = new Set(hidaseMinutes.map((m: any) => Number(m.slot)));

    setDismissedGhostMinuteIds((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((id) => {
        // Keep dismissal only while the stale record is still present in workspace state.
        // If DB is clean/missing it, clear the dismissal so UI follows real server state.
        if (!presentIds.has(id)) return false;
        return true;
      });
      if (next.length === prev.length) return prev;
      try {
        if (next.length) {
          sessionStorage.setItem(GHOST_MINUTE_SLOTS_KEY, JSON.stringify(next));
          localStorage.setItem(GHOST_MINUTE_SLOTS_KEY, JSON.stringify(next));
        } else {
          sessionStorage.removeItem(GHOST_MINUTE_SLOTS_KEY);
          localStorage.removeItem(GHOST_MINUTE_SLOTS_KEY);
        }
      } catch { /* ignore */ }
      return next;
    });

    // If a slot is truly gone from API/DB, there is nothing to "ghost"-block anymore.
    // (No-op except ensuring we don't keep stale local state around.)
    void presentSlots;
  }, [activeFamilyId, familyMeetingMinutes]);

  // Always re-fetch authoritative workspace state when viewing Hidase minutes,
  // so clean DB state replaces any stale frontend state immediately.
  useEffect(() => {
    if (activeFamilyId !== HIDASE_GHOST_FAMILY_ID) return;
    void refreshWorkspace().catch(() => undefined);
  }, [activeFamilyId, refreshWorkspace]);

  // Probe Hidase slots 1-3 file URLs and auto-clear ghost records when file is missing.
  useEffect(() => {
    const candidates = (familyMeetingMinutes || []).filter((m: any) =>
      isHidaseGhostCandidate(m) && !dismissedGhostMinuteIds.includes(m.id) && typeof m.fileUrl === 'string' && m.fileUrl
    );
    if (candidates.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const rec of candidates) {
        try {
          const url = buildApiUrl(rec.fileUrl);
          const res = await fetch(url, { method: 'GET', headers: getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : undefined });
          if (res.ok) continue;
          if (res.status === 404 || res.status === 410) {
            if (cancelled) return;
            markGhostMinuteDismissed(rec.id);
            // Best-effort server cleanup so the stale slot is actually freed.
            try { await deleteFamilyMeetingMinute(HIDASE_GHOST_FAMILY_ID, rec.id); } catch { /* ignore - local hide still unblocks UI */ }
          }
        } catch {
          // Network uncertainty: do not delete valid records.
        }
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyMeetingMinutes, dismissedGhostMinuteIds.join('|')]);

  const handleUploadMinuteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFamily || submitting || minuteUploading) return;
    if (!minuteFile) { notifyError(translateUi("እባክዎ የቃለ-ጉባኤ ፋይል ይምረጡ።")); return; }
    if (!minuteTopic.trim()) { notifyError(translateUi("የውይይት ርዕስ ያስፈልጋል።")); return; }
    const slotTaken = getVisibleFamilyMeetingMinutes(activeFamilyId).some((m: any) => m.slot === minuteSlot);
    if (slotTaken) { notifyError(translateUi("ይህ የውይይት ቁጥር ቀድሞ ተመዝግቧል።")); return; }
    setMinuteUploading(true);
    try {
      await uploadFamilyMeetingMinute({
        familyId: activeFamilyId,
        slot: minuteSlot,
        meetingDate: minuteDate,
        discussionTopic: minuteTopic.trim(),
        attendanceNotes: minuteAttendance.trim(),
        compositionNotes: minuteComposition.trim(),
        file: minuteFile,
      });
      notifySuccess(translateUi("የቤተሰብ ውይይት በተሳካ ሁኔታ ተመዝግቧል።"));
      // Force a clean re-fetch so the UI reflects authoritative server/workspace state immediately.
      await refreshWorkspace().catch(() => undefined);
      setMinuteModalOpen(false);
      setMinuteTopic('');
      setMinuteAttendance('');
      setMinuteComposition('');
      setMinuteFile(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : translateUi("የውይይት መዝገብ መጫን አልተቻለም።"));
    } finally {
      setMinuteUploading(false);
    }
  };

  const handleDeleteMeetingMinute = async (rec: FamilyMeetingMinute) => {
    if (!window.confirm(translateUi("ይህን የቤተሰብ ውይይት መዝገብ ሰርዝ?"))) return;
    try {
      setMinuteBusy(rec.id, true);
      await deleteFamilyMeetingMinute(activeFamilyId, rec.id);
      markGhostMinuteDismissed(rec.id); // prevent stale UI reappearance before/after refresh
      notifySuccess(translateUi("የቤተሰብ ውይይት መዝገብ ተሰርዟል።"));
      await refreshWorkspace().catch(() => undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : translateUi("አልተሳካም።");
      // If the server says it's already gone, clear local stale state and refresh.
      if (/not found|አልተገኘ|404/i.test(msg)) {
        markGhostMinuteDismissed(rec.id);
        await refreshWorkspace().catch(() => undefined);
      }
      notifyError(msg);
    } finally {
      setMinuteBusy(rec.id, false);
    }
  };

  const handleResetHidaseMinuteSlots = async () => {
    if (activeFamilyId !== HIDASE_GHOST_FAMILY_ID) return;
    if (!canManageFamily && !isSupervisor) return;
    const ok = window.confirm(translateUi("የሕዳሴ ቤተሰብ የውይይት 1-3 የተቀሩ የፊት-ገጽ መረጃዎች ይጸዳሉ እና ዳታው እንደገና ይጫናል። ቀጥል?"));
    if (!ok) return;
    setMinuteSyncing(true);
    try {
      clearDismissedGhostMinutes();
      setMinuteModalOpen(false);
      setPreviewDoc((prev) => (prev && String((prev as any).docCode || '').includes(`FAM-${HIDASE_GHOST_FAMILY_ID}-MIN-`) ? null : prev));
      await refreshWorkspace();
      notifySuccess(translateUi("የሕዳሴ ውይይት መረጃ ተዘምኗል።"));
    } catch (err) {
      notifyError(err instanceof Error ? err.message : translateUi("ዳታውን ማዘመን አልተቻለም።"));
    } finally {
      setMinuteSyncing(false);
    }
  };

  const handleDownloadDocument = async (doc: HibretDocument) => {
    if (!doc.fileUrl) return;
    const fileName = doc.fileName || `${doc.docCode}.pdf`;
    if (doc.fileUrl.startsWith('/api/files/')) {
      try {
        const blobUrl = await fetchAuthorizedFileBlobUrl(doc.fileUrl);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      } catch {
        setPreviewDoc(doc);
      }
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = doc.fileUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const handleExportFamilyRoster = () => {
    const headers = [
      'ተ.ቁ',
      'መለያ ኮድ',
      'ሙሉ ስም',
      'ፆታ',
      'ብሔር',
      'በድርጅት ያለው ኃላፊነት',
      'ወርሃዊ መዋጮ (ብር)',
      'ስልክ ቁጥር',
    ];
    const rows = familyMembers.map((m, idx) => [
      String(idx + 1),
      m.memberCode,
      m.nameAm,
      m.gender ?? '-',
      m.ethnicityAm ?? '-',
      m.orgResponsibilityAm ?? 'አባል',
      String(m.monthlyContributionBirr ?? 54.28),
      m.phone,
    ]);
    exportRowsToCsv(headers, rows, `tsinat_family_${activeFamilyId}_roster`);
    notifySuccess(translateUi("የቤተሰብ አባላት ዝርዝሩ በተሳካ ሁኔታ ተወርዷል።"));
  };

  const totalFamilyBirr = familyMembers.reduce(
    (sum, m) => sum + (Number(m.monthlyContributionBirr) || 0),
    0
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {isSupervisor
                ? translateUi("ሙሉ የ4ቱ ቤተሰቦች እይታ (የሕብረት አመራር)")
                : isFamilyChair
                  ? translateUi("የተመደበልዎ ቤተሰብ መሥሪያ ገጽ ብቻ")
                  : translateUi("የግል ቤተሰብዎ እይታ (የአባል መለያ)")}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink-light dark:text-ink-dark">
            {isSupervisor ? translateUi("የቤተሰቦች ማህደር") : activeFamilyMeta.nameAm}
          </h1>
        </div>

        {canManageFamily && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAddMemberOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{translateUi("አባል ጨምር")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-brand-accent" />
              <span>{translateUi("የቤተሰብ ውይይት መዝግብ")}</span>
            </button>
            <button
              type="button"
              onClick={() => setDocModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-brand-primary" />
              <span>{translateUi("ፋይል / ቃለ-ጉባኤ ጫን")}</span>
            </button>
          </div>
        )}
      </div>

      {/* 4-Family Switcher (Only visible to Chairperson / Vice Chairperson) */}
      {isSupervisor && (
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          role="tablist"
        >
          {HIBRET_FAMILIES_META.map((fam) => {
            const count = members.filter((m) => m.familyId === fam.id).length;
            const active = fam.id === activeFamilyId;
            return (
              <button
                key={fam.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedFamilyId(fam.id);
                  setSearch('');
                }}
                className={`text-left rounded-[var(--radius-control)] border p-4 transition-colors cursor-pointer ${
                  active
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark hover:border-brand-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Users
                    className={`h-4 w-4 ${
                      active ? "text-white" : "text-brand-primary dark:text-brand-primary-light"
                    }`}
                  />
                  <span className="font-mono-tabular text-xs font-bold">
                    {count} {translateUi("አባላት")}
                  </span>
                </div>
                <p className="mt-2 font-display text-sm font-bold">
                  {fam.nameAm}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Family Info Strip */}
      <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {activeFamilyMeta.nameAm}
          </h2>
          {activeFamilyChair && (
            <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {translateUi("የቤተሰብ ሰብሳቢ፦")}{' '}
              <span className="font-semibold text-ink-light dark:text-ink-dark">
                {activeFamilyChair.fullNameAm}
              </span>
              {activeFamilyChair.phone && (
                <>
                  {' · '}
                  <span className="font-mono-tabular">
                    {activeFamilyChair.phone}
                  </span>
                </>
              )}
            </p>
          )}
          {(activeFamilyMeta.meetingDayAm ||
            activeFamilyMeta.meetingTimeAm ||
            activeFamilyMeta.meetingPlaceAm) && (
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
              <MapPin className="h-3.5 w-3.5 text-brand-accent dark:text-brand-gold" />
              <span>
                {translateUi("ሳምንታዊ መድረክ፦")} {activeFamilyMeta.meetingDayAm}{' '}
                {activeFamilyMeta.meetingTimeAm} · {activeFamilyMeta.meetingPlaceAm}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <p className="text-ink-muted-light dark:text-ink-muted-dark">
              {translateUi("ጠቅላላ አባላት")}
            </p>
            <p className="mt-0.5 font-mono-tabular text-lg font-bold text-ink-light dark:text-ink-dark">
              {familyMembers.length}
            </p>
          </div>
          {canManageFamily && (
            <div>
              <p className="text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("ወርሃዊ መዋጮ ድምር")}
              </p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-brand-primary dark:text-brand-primary-light">
                {formatBirr(totalFamilyBirr)}
              </p>
            </div>
          )}
        </div>
      </section>

      {isMember && ownMemberRecord && (
        <section className="rounded-[var(--radius-card)] border border-brand-primary/30 bg-brand-primary-soft/45 dark:bg-brand-primary/10 p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
                {translateUi("የግል የአባልነት ሁኔታዬ")}
              </p>
              <h3 className="mt-0.5 font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {ownMemberRecord.nameAm}
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("መለያ ኮድ፦")}{' '}
                <span className="font-mono-tabular font-semibold text-ink-light dark:text-ink-dark">
                  {ownMemberRecord.memberCode}
                </span>{' '}
                {translateUi("· ኃላፊነት፦")} {ownMemberRecord.orgResponsibilityAm ?? 'አባል'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <p className="text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ወርሃዊ መዋጮ")}
                </p>
                <p className="mt-0.5 font-mono-tabular text-base font-bold text-brand-primary dark:text-brand-primary-light">
                  {formatBirr(ownMemberRecord.monthlyContributionBirr)}
                </p>
              </div>
              <div>
                <p className="text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("የአባልነት ሁኔታ")}
                </p>
                <p className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  {ownMemberRecord.status === 'Active'
                    ? translateUi("ንቁ አባል")
                    : ownMemberRecord.status === 'Inactive'
                      ? translateUi("ንቁ ያልሆነ")
                      : ownMemberRecord.status}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Family Members Roster */}
      <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
              {translateUi("የቤተሰብ አባላት ዝርዝር")}
            </h3>
            <p className="text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
              {translateUi("የሚታዩ አባላት፦")} {familyMembers.length} {translateUi("ከ")} {familyMembersTotal.length}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={translateUi("በስም፣ በስልክ ወይም በኃላፊነት ፈልግ...")}
                className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                  aria-label={translateUi("ፍለጋን አጽዳ")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={genderFilter}
              onChange={(e) =>
                setGenderFilter(e.target.value as 'ALL' | 'ወ' | 'ሴ')
              }
              aria-label={translateUi("በፆታ አጣራ")}
              className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            >
              <option value="ALL">{translateUi("ሁሉም ፆታ")}</option>
              <option value="ወ">{translateUi("ወ (ወንድ)")}</option>
              <option value="ሴ">{translateUi("ሴ (ሴት)")}</option>
            </select>
            {(search || genderFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setGenderFilter('ALL');
                }}
                className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{translateUi("አጽዳ")}</span>
              </button>
            )}
            {canManageFamily && (
              <button
                type="button"
                onClick={handleExportFamilyRoster}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 px-3 py-1.5 text-xs font-semibold text-brand-primary dark:text-brand-primary-light cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{translateUi("በኤክሴል አውርድ")}</span>
              </button>
            )}
          </div>
        </div>

        {familyMembers.length === 0 ? (
          <p className="py-8 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {familyMembersTotal.length > 0
              ? translateUi("በገቡት ፍለጋ እና ማጣሪያ የተገኘ የቤተሰብ አባል የለም።")
              : translateUi("እስካሁን የተመዘገበ የቤተሰብ አባል የለም።")}
          </p>
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {familyMembers.map((m, idx) => {
                const isOwnRow = Boolean(
                  ownMemberRecord && ownMemberRecord.id === m.id
                );
                return (
                  <div
                    key={m.id}
                    className={`rounded-[var(--radius-control)] border p-3.5 space-y-2 ${
                      isOwnRow
                        ? "border-brand-primary/30 bg-brand-primary-soft/35 dark:bg-brand-primary/15"
                        : "border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono-tabular text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                          #{idx + 1}
                        </span>
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink-light dark:text-ink-dark">
                          <span>{m.nameAm}</span>
                          {isOwnRow && (
                            <span className="rounded bg-brand-primary px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {translateUi("እርስዎ")}
                            </span>
                          )}
                        </p>
                      </div>
                      {canManageFamily && (
                        <span className="font-mono-tabular shrink-0 text-sm font-bold text-brand-primary dark:text-brand-primary-light">
                          {formatBirrAmount(m.monthlyContributionBirr)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                      <span>{translateUi("ፆታ")}: {m.gender ?? '-'}</span>
                      <span>{translateUi("ኃላፊነት")}: {m.orgResponsibilityAm ?? 'አባል'}</span>
                      {canManageFamily && (
                        <>
                          <span>{translateUi("ብሔር")}: {m.ethnicityAm ?? '-'}</span>
                          <span>{translateUi("ስልክ ቁጥር")}: {m.phone}</span>
                        </>
                      )}
                    </div>
                    {canManageFamily && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-slate-800 cursor-pointer"
                          aria-label={translateUi("አስተካክል")}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{translateUi("አስተካክል")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { void deleteFamilyMember(m.id); }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-3 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          aria-label={translateUi("ሰርዝ")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{translateUi("ሰርዝ")}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="hidden max-h-[65vh] overflow-x-auto overflow-y-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 md:block">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-surface-light dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-ink-muted-light dark:text-ink-muted-dark">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">{translateUi("ተ.ቁ")}</th>
                  <th className="px-3 py-2.5 font-semibold">{translateUi("ሙሉ ስም")}</th>
                  <th className="px-3 py-2.5 font-semibold">{translateUi("ፆታ")}</th>
                  {canManageFamily && (
                    <th className="px-3 py-2.5 font-semibold">{translateUi("ብሔር")}</th>
                  )}
                  <th className="px-3 py-2.5 font-semibold">{translateUi("ኃላፊነት")}</th>
                  {canManageFamily && (
                    <>
                      <th className="px-3 py-2.5 font-semibold text-right">{translateUi("መዋጮ (ብር)")}</th>
                      <th className="px-3 py-2.5 font-semibold">{translateUi("ስልክ ቁጥር")}</th>
                      <th className="px-3 py-2.5 font-semibold text-right">{translateUi("እርምጃ")}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {familyMembers.map((m, idx) => {
                  const isOwnRow = Boolean(
                    ownMemberRecord && ownMemberRecord.id === m.id
                  );
                  return (
                    <tr
                      key={m.id}
                      className={
                        isOwnRow
                          ? "bg-brand-primary-soft/35 dark:bg-brand-primary/15"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }
                    >
                      <td className="px-3 py-2.5 font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-ink-light dark:text-ink-dark whitespace-nowrap">
                        <span>{m.nameAm}</span>
                        {isOwnRow && (
                          <span className="ml-2 rounded bg-brand-primary px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {translateUi("እርስዎ")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-ink-light dark:text-ink-dark">
                        {m.gender ?? '-'}
                      </td>
                      {canManageFamily && (
                        <td className="px-3 py-2.5 text-ink-light dark:text-ink-dark whitespace-nowrap">
                          {m.ethnicityAm ?? '-'}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-ink-light dark:text-ink-dark whitespace-nowrap">
                        {m.orgResponsibilityAm ?? 'አባል'}
                      </td>
                      {canManageFamily && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono-tabular text-ink-light dark:text-ink-dark">
                            {formatBirrAmount(m.monthlyContributionBirr)}
                          </td>
                          <td className="px-3 py-2.5 font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark whitespace-nowrap">
                            {m.phone}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-primary dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={translateUi("አስተካክል")}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void deleteFamilyMember(m.id);
                              }}
                              className="ml-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                              aria-label={translateUi("ሰርዝ")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>


      {/* Family Meeting Minutes (1-12) */}
      {(() => {
        const minutes = getVisibleFamilyMeetingMinutes(activeFamilyId)
          .slice()
          .sort((a: any,b: any) => a.slot - b.slot);
        const bySlot = new Map(minutes.map((m: any)=>[m.slot,m]));
        const canUploadMinutes = canManageFamily; // family chair of this family
        const canReviewMinutes = isSupervisor || (currentAccount?.role === 'COORDINATOR' && currentAccount.sectorId === 'politics');
        const securedCount = minutes.filter((m: any)=>m.isSecured || m.status==='secured').length;
        return (
          <section className="mt-6 rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-sm">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-primary dark:text-brand-primary-light">{translateUi("የቤተሰብ ውይይት መዝገብ")}</p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink-light dark:text-ink-dark">{translateUi("የቤተሰብ ውይይቶች (1–12)")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("እያንዳንዱ ውይይት የተቃኘ ቃለ-ጉባኤ (ምስል/PDF)፣ ቀን፣ ርዕስ፣ ተሳትፎ እና የገምጋሚ ሁኔታ ይይዛል። በሰብሳቢ/ምክትል ሰብሳቢ ወይም በፖለቲካ ዘርፍ ከተገመገመ በኋላ መዝገቡ ይቆለፋል።")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900">
                  {translateUi("የተጠበቁ")} {securedCount}/12
                </span>
                {(canUploadMinutes || isSupervisor) && activeFamilyId === HIDASE_GHOST_FAMILY_ID && (
                  <button
                    type="button"
                    onClick={() => void handleResetHidaseMinuteSlots()}
                    disabled={minuteSyncing}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    title={translateUi("የተቀረ የፊት-ገጽ መረጃ ካለ ያጸዳል እና ከሰርቨር እንደገና ይጭናል")}
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${minuteSyncing ? 'animate-spin' : ''}`} />
                    <span>{minuteSyncing ? translateUi("በማዘመን ላይ...") : translateUi("ዳታ አዘምን / ጸዳ")}</span>
                  </button>
                )}
                {canUploadMinutes && (
                  <button type="button" onClick={() => { setMinuteSlot(([1,2,3,4,5,6,7,8,9,10,11,12].find(n=>!bySlot.has(n)) as number) || 1); setMinuteDate(todayDate); setMinuteModalOpen(true); }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer">
                    <Upload className="h-3.5 w-3.5" /> <span>{translateUi("የውይይት መዝገብ ጫን")}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({length:12}, (_,i)=>i+1).map((slot) => {
                const rec = bySlot.get(slot) as FamilyMeetingMinute | undefined;
                const locked = Boolean(rec && (rec.isSecured || rec.status === 'secured'));
                return (
                  <div key={slot} className={`rounded-[var(--radius-control)] border p-3 ${locked ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/10" : rec ? "border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/10" : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink-light dark:text-ink-dark">{translateUi("የቤተሰብ ውይይት")} {slot}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">{rec ? rec.meetingDate : translateUi("ገና አልተመዘገበም")}</p>
                      </div>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${locked ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" : rec ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                        {locked ? <><Lock className="h-3 w-3"/> {translateUi("የተጠበቀ")}</> : rec ? <><Clock className="h-3 w-3"/> {translateUi("የተመዘገበ")}</> : translateUi("ባዶ")}
                      </span>
                    </div>
                    {rec ? (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-xs font-semibold text-ink-light dark:text-ink-dark line-clamp-2">{rec.discussionTopic}</p>
                        {rec.attendanceNotes && <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark line-clamp-2">{translateUi("ተሳትፎ፡")} {rec.attendanceNotes}</p>}
                        {rec.compositionNotes && <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark line-clamp-2">{translateUi("ቅንብር፡")} {rec.compositionNotes}</p>}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button type="button" onClick={() => setPreviewDoc({ id: rec.id, docCode: `FAM-${activeFamilyId}-MIN-${rec.slot}`, titleAm: `የቤተሰብ ውይይት ${rec.slot}`, summaryAm: rec.discussionTopic || rec.compositionNotes || rec.attendanceNotes || '', fileUrl: rec.fileUrl, fileName: rec.fileName, submittedBy: rec.uploadedByName, date: rec.meetingDate, status: locked ? 'APPROVED' : 'PENDING', scope: 'FAMILY', familyId: activeFamilyId } as any)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                            <Eye className="h-3 w-3" /> {translateUi("ክፈት / አንብብ")}
                          </button>
                          {rec.fileUrl && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadDocument({
                                id: rec.id,
                                docCode: `FAM-${activeFamilyId}-MIN-${rec.slot}`,
                                titleAm: `የቤተሰብ ውይይት ${rec.slot}`,
                                summaryAm: rec.discussionTopic || '',
                                fileUrl: rec.fileUrl,
                                fileName: rec.fileName,
                                submittedBy: rec.uploadedByName,
                                date: rec.meetingDate,
                                status: locked ? 'APPROVED' : 'PENDING',
                                scope: 'FAMILY',
                                familyId: activeFamilyId,
                              } as HibretDocument)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                              <Download className="h-3 w-3" /> {translateUi("አውርድ")}
                            </button>
                          )}
                          {canReviewMinutes && !locked && (
                            <button type="button" onClick={async ()=>{ try{ await reviewFamilyMeetingMinute(activeFamilyId, rec.id); notifySuccess(translateUi("የቤተሰብ ውይይት ቃለ-ጉባኤ ተገምግሞ ተቆልፏል።")); } catch(err){ notifyError(err instanceof Error ? err.message : translateUi("አልተሳካም።")); } }}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer">
                              <ShieldCheck className="h-3 w-3" /> {translateUi("ገምግሞ ቆልፍ")}
                            </button>
                          )}
                          {canUploadMinutes && (
                            <button type="button" disabled={Boolean(minuteBusyById[rec.id])} onClick={() => void handleDeleteMeetingMinute(rec)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 dark:border-red-900 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60">
                              <Trash2 className="h-3 w-3" /> {translateUi("ሰርዝ")}
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {translateUi("የጫነው፡")} {rec.uploadedByName} • {new Date(rec.uploadedAt).toLocaleDateString('am-ET')}
                          {locked && rec.reviewedByName ? ` • ገምጋሚ፡ ${rec.reviewedByName}` : ''}
                        </p>
                        <p className="text-[10px] font-mono text-slate-400 break-all">{translateUi("SHA-256:")} {rec.sha256.slice(0,16)}…</p>
                      </div>
                    ) : (
                      <div className="mt-3">
                        {canUploadMinutes ? (
                          <button type="button" onClick={() => { setMinuteSlot(slot); setMinuteDate(todayDate); setMinuteModalOpen(true); }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                            <Plus className="h-3 w-3" /> {translateUi("ይህን ቦታ ሙላ")}
                          </button>
                        ) : (
                          <p className="text-[11px] text-slate-400">{translateUi("መዝገብ የለም።")}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}
      {/* Family Activities & Documents */}
      <div
        className={`grid grid-cols-1 gap-6 ${
          canManageFamily ? "lg:grid-cols-2" : ''
        }`}
      >
        <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-brand-accent dark:text-brand-gold" />
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("የቤተሰቡ ውይይቶች እና እንቅስቃሴዎች")}
              </h3>
            </div>
            <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {familyActivitiesList.length} / {familyActivitiesTotal.length}
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
              placeholder={translateUi("የቤተሰብ ውይይት ወይም ቦታ ፈልግ...")}
              className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
            />
            {activitySearch && (
              <button
                type="button"
                onClick={() => setActivitySearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                aria-label={translateUi("ፍለጋን አጽዳ")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {familyActivitiesList.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
              {familyActivitiesTotal.length > 0
                ? translateUi("በገቡት ቁልፍ ቃል የተገኘ የቤተሰብ ውይይት የለም።")
                : translateUi("እስካሁን የተመዘገበ የቤተሰብ ውይይት የለም።")}
            </p>
          ) : (
            <div className="space-y-3">
              {familyActivitiesList.map((act) => (
                <div
                  key={act.id}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                    <span className="font-semibold text-brand-accent dark:text-brand-gold">
                      {act.activityTypeAm}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular">{act.date}</span>
                      {canManageFamily && (
                        <button
                          type="button"
                          onClick={() => {
                            void deleteFamilyActivity(act.id);
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label={translateUi("ውይይቱን ሰርዝ")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                    {act.titleAm}
                  </p>
                  <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                    {act.notesAm}
                  </p>
                  <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("ቦታ፦")} {act.locationAm} {translateUi("· ተሳታፊዎች፦")}{' '}
                    <span className="font-mono-tabular font-semibold">
                      {act.attendeesCount}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {canManageFamily && (
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-brand-primary dark:text-brand-primary-light" />
                <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የቤተሰቡ ፋይሎች እና ቃለ-ጉባኤዎች")}
                </h3>
              </div>
              <span className="font-mono-tabular text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {familyDocsList.length} / {familyDocsTotal.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder={translateUi("በርዕስ ወይም በኮድ ፈልግ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-7 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
                {docSearch && (
                  <button
                    type="button"
                    onClick={() => setDocSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-light dark:hover:text-ink-dark cursor-pointer"
                    aria-label={translateUi("ፍለጋን አጽዳ")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <select
                value={docStatusFilter}
                onChange={(e) =>
                  setDocStatusFilter(
                    e.target.value as 'ALL' | 'APPROVED' | 'PENDING'
                  )
                }
                aria-label={translateUi("በማጽደቅ ሁኔታ አጣራ")}
                className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-2.5 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
              >
                <option value="ALL">{translateUi("ሁሉም ሁኔታ")}</option>
                <option value="APPROVED">{translateUi("✓ የጸደቀ")}</option>
                <option value="PENDING">{translateUi("በመጠባበቅ ላይ")}</option>
              </select>
            </div>

            {familyDocsList.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {familyDocsTotal.length > 0
                  ? translateUi("በገቡት ፍለጋ እና ማጣሪያ የተገኘ የቤተሰብ ሰነድ የለም።")
                  : translateUi("እስካሁን የተቀመጠ የቤተሰብ ሰነድ የለም።")}
              </p>
            ) : (
              <div className="space-y-3">
                {familyDocsList.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                        {doc.docCode} · {doc.date}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          doc.status === 'APPROVED'
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-brand-accent dark:text-brand-gold"
                        }`}
                      >
                        {doc.status === 'APPROVED' ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{translateUi("የጸደቀ")}</span>
                          </>
                        ) : (
                          <>
                            <Clock className="h-3 w-3" />
                            <span>{translateUi("በመጠባበቅ ላይ")}</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-ink-light dark:text-ink-dark">
                      {doc.titleAm}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                      >
                        <Eye className="h-3 w-3 text-brand-primary" />
                        <span>{translateUi("እይ")}</span>
                      </button>
                      {doc.fileUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadDocument(doc);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          <span>{translateUi("አውርድ")}</span>
                        </button>
                      )}
                      {isSupervisor && doc.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => {
                            void approveDocument(doc.id);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{translateUi("አጽድቅ")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void deleteDocument(doc.id);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900 px-2 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{translateUi("ሰርዝ")}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {previewDoc && (
        <PDFViewer
          isOpen={Boolean(previewDoc)}
          titleAm={previewDoc.titleAm}
          docCode={previewDoc.docCode}
          summaryAm={previewDoc.summaryAm}
          fileUrl={previewDoc.fileUrl}
          fileName={previewDoc.fileName}
          submittedBy={previewDoc.submittedBy}
          submittedDate={previewDoc.date}
          status={previewDoc.status}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {/* Add Member Modal */}
      {addMemberOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAddMemberOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("ወደ")} {activeFamilyMeta.nameAm} {translateUi("አዲስ አባል መጨመሪያ")}
              </h3>
              <button
                type="button"
                onClick={() => setAddMemberOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddMemberSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ሙሉ ስም (ከነአያት)")}
                </label>
                <input
                  type="text"
                  required
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ፆታ")}
                  </label>
                  <select
                    value={mGender}
                    onChange={(e) => setMGender(e.target.value as 'ወ' | 'ሴ')}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    <option value="ወ">{translateUi("ወ (ወንድ)")}</option>
                    <option value="ሴ">{translateUi("ሴ (ሴት)")}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ብሔር")}
                  </label>
                  <input
                    type="text"
                    value={mEthnicity}
                    onChange={(e) => setMEthnicity(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("በድርጅት ኃላፊነት")}
                  </label>
                  <input
                    type="text"
                    value={mResp}
                    onChange={(e) => setMResp(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ወርሃዊ መዋጮ (ብር)")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={mBirr}
                    onChange={(e) => setMBirr(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ስልክ ቁጥር")}
                  </label>
                  <input
                    type="text"
                    value={mPhone}
                    onChange={(e) => setMPhone(e.target.value)}
                    placeholder="+251-9..."
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የአባልነት ዘመን")}
                  </label>
                  <input
                    type="text"
                    value={mYear}
                    onChange={(e) => setMYear(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddMemberOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                >
                  {translateUi("አባሉን መዝግብ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Member Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingMember(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("የአባል መረጃ ማስተካከያ")}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleEditMemberSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ሙሉ ስም")}
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("በድርጅት ኃላፊነት")}
                </label>
                <input
                  type="text"
                  value={editResp}
                  onChange={(e) => setEditResp(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ወርሃዊ መዋጮ (ብር)")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editBirr}
                    onChange={(e) => setEditBirr(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ስልክ ቁጥር")}
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                >
                  {translateUi("ለውጡን አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Family Activity Modal */}
      {actModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {withYePrefix(activeFamilyMeta.nameAm)} {translateUi("እንቅስቃሴ መመዝገቢያ")}
              </h3>
              <button
                type="button"
                onClick={() => setActModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddActivitySubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የእንቅስቃሴው ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ዓይነት")}
                  </label>
                  <input
                    type="text"
                    value={actType}
                    onChange={(e) => setActType(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ቀን")}
                  </label>
                  <input
                    type="date"
                    value={actDate}
                    onChange={(e) => setActDate(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ቦታ")}
                  </label>
                  <input
                    type="text"
                    value={actLocation}
                    onChange={(e) => setActLocation(e.target.value)}
                    placeholder={activeFamilyMeta.meetingPlaceAm}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተገኙ አባላት ብዛት")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={actAttendees}
                    onChange={(e) => setActAttendees(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ማስታወሻ")}
                </label>
                <textarea
                  rows={2}
                  value={actNotes}
                  onChange={(e) => setActNotes(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                >
                  {translateUi("እንቅስቃሴውን አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Family Document Modal */}
      {docModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDocModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {withYePrefix(activeFamilyMeta.nameAm)} {translateUi("ሰነድ መጫኛ")}
              </h3>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddDocSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የሰነድ ኮድ")}
                </label>
                <input
                  type="text"
                  value={docCode}
                  onChange={(e) => setDocCode(e.target.value)}
                  placeholder={`ወ12/ቤ${activeFamilyId}/002/2018`}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የሰነዱ ርዕስ")}
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ማጠቃለያ")}
                </label>
                <textarea
                  rows={2}
                  value={docSummary}
                  onChange={(e) => setDocSummary(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>
              <label className="flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark cursor-pointer">
                <Upload className="h-4 w-4 text-brand-primary" />
                <span>
                  {uploadingFile
                    ? translateUi("ፋይሉን በመጫን ላይ...")
                    : docFileName || 'PDF ፋይል ምረጥ (አማራጭ)'}
                </span>
                <input
                  type="file"
                  
                  onChange={(e) => {
                    void handleDocFile(e.target.files?.[0]);
                  }}
                  className="hidden"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  disabled={uploadingFile || submitting}
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? translateUi("በመጫን ላይ...") : translateUi("ሰነዱን ጫን")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Family Meeting Minute Modal */}
      {minuteModalOpen && canManageFamily && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" onClick={() => !minuteUploading && setMinuteModalOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl">
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:items-center sm:px-5 sm:py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-primary dark:text-brand-primary-light">{translateUi("የቤተሰብ ውይይት")}</p>
                <h2 className="mt-0.5 font-display text-lg font-bold text-ink-light dark:text-ink-dark">{translateUi("የውይይት መዝገብ መጨመር")}</h2>
              </div>
              <button type="button" onClick={() => !minuteUploading && setMinuteModalOpen(false)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" aria-label={translateUi("ዝጋ")}><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUploadMinuteSubmit} className="space-y-3 px-5 py-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የውይይት ቁጥር (1–12)")}</label>
                  <select value={minuteSlot} onChange={(e)=>setMinuteSlot(Number(e.target.value))} className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
                    {Array.from({length:12},(_,i)=>i+1).map(n => {
                      const taken = getVisibleFamilyMeetingMinutes(activeFamilyId).some((m:any)=>m.slot===n);
                      return <option key={n} value={n} disabled={taken}>{'የቤተሰብ ውይይት ' + n + (taken ? translateUi(" (ተመዝግቧል)") : '')}</option>;
                    })}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የተካሄደበት ቀን")}</label>
                  <input type="date" value={minuteDate} onChange={(e)=>setMinuteDate(e.target.value)} className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የውይይት ርዕስ")}</label>
                <input type="text" value={minuteTopic} onChange={(e)=>setMinuteTopic(e.target.value)} required className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" placeholder={translateUi("የውይይቱ ዋና ርዕስ")} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የተሳትፎ ማስታወሻ")}</label>
                <textarea value={minuteAttendance} onChange={(e)=>setMinuteAttendance(e.target.value)} rows={2} className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" placeholder={translateUi("የተገኙ አባላት ብዛት/ዝርዝር")} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የውይይት ድምዳሜ / ተጨማሪ ማስታወሻ")}</label>
                <textarea value={minuteComposition} onChange={(e)=>setMinuteComposition(e.target.value)} rows={2} className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" placeholder={translateUi("አጭር ድምዳሜ ወይም የተወሰነ ነጥብ")} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">{translateUi("የተቃኘ ቃለ-ጉባኤ ፋይል (ምስል/PDF)")}</label>
                <input type="file" onChange={(e)=>setMinuteFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-primary" />
                <p className="text-[10px] text-slate-500">{translateUi("ከተጫነ በኋላ በሰብሳቢ/ምክትል ሰብሳቢ ወይም በፖለቲካ ዘርፍ ሲገመገም ይቆለፋል እና አይተካም።")}</p>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" disabled={minuteUploading} onClick={()=>setMinuteModalOpen(false)} className="rounded-[var(--radius-control)] px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer">{translateUi("ይቅር")}</button>
                <button type="submit" disabled={minuteUploading} className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer">
                  {minuteUploading ? translateUi("በመጫን ላይ...") : translateUi("መዝገብ አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
