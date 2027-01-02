import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiFetch, clearApiReadCache, getAuthToken, readStoredAuthAccount, setAuthToken, setStoredAuthAccount } from '../services/apiClient';
import type {
  FamilyMeetingMinute,
  CallAnnouncement,
  CommitteeMemberEntry,
  CommitteeRegistryItem,
  CoordinatorSectorId,
  ExperienceMediaItem,
  FamilyActivity,
  FamilyId,
  Form1Row,
  Form2Row,
  Form3Row,
  Form4Row,
  Form5Row,
  Form6Row,
  Form7Row,
  Form8Row,
  FormApprovalStatus,
  HibretAccount,
  HibretDocument,
  HibretNewsPost,
  HibretRole,
  LoginDirectoryAccount,
  LoginTargetKey,
  LoginTargetType,
  MemberProfile,
  NewsCommitteeId,
  NewsCommitteeNote,
  SectorTask,
  SectorTaskStatus,
  Theme,
} from '../types';

export interface OfficialFormsState {
  form1: Form1Row[];
  form2: Form2Row[];
  form3: Form3Row[];
  form4: Form4Row[];
  form5: Form5Row[];
  form6: Form6Row[];
  form7: Form7Row[];
  form8: Form8Row[];
}

export type OfficialFormKey = keyof OfficialFormsState;

const EMPTY_FORMS: OfficialFormsState = {
  form1: [],
  form2: [],
  form3: [],
  form4: [],
  form5: [],
  form6: [],
  form7: [],
  form8: [],
};

const THEME_STORAGE_KEY = 'tsinat_portal_theme_v1';

function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ፋይሉን ማንበብ አልተቻለም።'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

interface WorkspacePayload {
  account: HibretAccount;
  hasDocsVaultPassword: boolean;
  accounts: HibretAccount[];
  newsPosts: HibretNewsPost[];
  callAnnouncements: CallAnnouncement[];
  documents: HibretDocument[];
  sectorTasks: SectorTask[];
  committeeNotes: NewsCommitteeNote[];
  committees: CommitteeRegistryItem[];
  familyActivities: FamilyActivity[];
  familyMeetingMinutes: FamilyMeetingMinute[];
  members: MemberProfile[];
  experienceMedia: ExperienceMediaItem[];
  forms: OfficialFormsState;
  formApprovals: Partial<Record<OfficialFormKey, FormApprovalStatus>>;
}

interface PublicPayload {
  newsPosts: HibretNewsPost[];
  publicDocuments: HibretDocument[];
  callAnnouncements: CallAnnouncement[];
}

interface DirectoryPayload {
  hasChairpersonPassword: boolean;
  hasDocsVaultPassword: boolean;
  accounts: LoginDirectoryAccount[];
}

interface AppContextValue {
  currentAccount: HibretAccount | null;
  accounts: HibretAccount[];
  loginDirectory: LoginDirectoryAccount[];
  hasChairpersonPassword: boolean;
  hasDocsVaultPassword: boolean;
  publicNewsPosts: HibretNewsPost[];
  publicDocuments: HibretDocument[];
  publicCalls: CallAnnouncement[];
  newsPosts: HibretNewsPost[];
  callAnnouncements: CallAnnouncement[];
  documents: HibretDocument[];
  sectorTasks: SectorTask[];
  committeeNotes: NewsCommitteeNote[];
  committees: CommitteeRegistryItem[];
  familyActivities: FamilyActivity[];
  familyMeetingMinutes: FamilyMeetingMinute[];
  members: MemberProfile[];
  experienceMedia: ExperienceMediaItem[];
  forms: OfficialFormsState;
  formApprovals: Partial<Record<OfficialFormKey, FormApprovalStatus>>;
  theme: Theme;
  todayDate: string;
  isSupervisor: boolean;
  isOversight: boolean;
  isLoadingData: boolean;
  toggleTheme: () => void;
  refreshPublicAndDirectory: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  bootstrapChairperson: (
    password: string
  ) => Promise<{ ok: boolean; account?: HibretAccount; error?: string }>;
  loginWithAccount: (input: {
    accountId?: string;
    password: string;
    targetType?: LoginTargetType;
    targetKey?: LoginTargetKey;
    expectedRole?: string;
    expectedSectorId?: CoordinatorSectorId;
    expectedCommitteeId?: NewsCommitteeId;
    expectedFamilyId?: FamilyId;
  }) => Promise<{ ok: boolean; account?: HibretAccount; error?: string }>;
  registerMemberAccount: (input: {
    fullNameAm: string;
    familyId: FamilyId;
    memberId?: string;
    password: string;
    phone?: string;
  }) => Promise<{ ok: boolean; account?: HibretAccount; error?: string }>;
  logout: () => Promise<void>;
  createManagedAccount: (input: {
    fullNameAm: string;
    role: HibretRole;
    sectorId?: CoordinatorSectorId;
    committeeId?: NewsCommitteeId;
    familyId?: FamilyId;
    hasHibretOversight?: boolean;
    phone?: string;
    occupationAm?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateManagedAccount: (
    accountId: string,
    updates: {
      fullNameAm?: string;
      phone?: string;
      occupationAm?: string;
      hasHibretOversight?: boolean;
      sectorId?: CoordinatorSectorId;
      committeeId?: NewsCommitteeId;
      familyId?: FamilyId;
      password?: string;
      confirmPassword?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteManagedAccount: (accountId: string) => Promise<{ ok: boolean; error?: string }>;
  updateOwnProfile: (updates: {
    fullNameAm: string;
    phone?: string;
    occupationAm?: string;
    personalPlan?: string;
    avatarUrl?: string | null;
  }) => Promise<void>;
  changePin: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  setupDocsVaultPassword: (
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyDocsVaultPassword: (
    password: string
  ) => Promise<{ ok: boolean; needsSetup?: boolean; error?: string }>;
  changeDocsVaultPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  uploadFileToServer: (
    file: File,
    options?: { allowAnyType?: boolean }
  ) => Promise<{ url: string; fileName: string; mimeType: string; sizeBytes: number; sha256?: string }>;
  addNewsPost: (
    post: Omit<HibretNewsPost, 'id' | 'publishedDate' | 'authorName'> & {
      authorName?: string;
    }
  ) => Promise<void>;
  toggleNewsPublic: (postId: string, publishedToPublic: boolean) => Promise<void>;
  deleteNewsPost: (postId: string) => Promise<void>;
  addCallAnnouncement: (
    call: Omit<CallAnnouncement, 'id' | 'issuedBy' | 'publishedDate'>
  ) => Promise<void>;
  toggleCallPublic: (callId: string, publishedToPublic: boolean) => Promise<void>;
  deleteCallAnnouncement: (callId: string) => Promise<void>;
  addDocument: (
    doc: Omit<
      HibretDocument,
      'id' | 'status' | 'approvedBy' | 'approvedDate' | 'submittedBy' | 'date'
    >
  ) => Promise<void>;
  approveDocument: (docId: string) => Promise<void>;
  toggleDocumentPublic: (docId: string, isPublic: boolean) => Promise<void>;
  deleteDocument: (docId: string) => Promise<void>;
  addSectorTask: (
    task: Omit<SectorTask, 'id' | 'assignedToAm' | 'status'>
  ) => Promise<void>;
  updateSectorTaskStatus: (
    taskId: string,
    status: SectorTaskStatus
  ) => Promise<void>;
  addCommitteeNote: (input: {
    committeeId: NewsCommitteeId;
    titleAm: string;
    contentAm: string;
  }) => Promise<void>;
  updateCommitteeNoteStatus: (
    noteId: string,
    status: NewsCommitteeNote['status']
  ) => Promise<void>;
  deleteCommitteeNote: (noteId: string) => Promise<void>;
  addCommitteeRegistryItem: (input: {
    committeeNameAm: string;
    purposeAm: string;
    members: Omit<CommitteeMemberEntry, 'id'>[];
    notesAm: string;
  }) => Promise<void>;
  updateCommitteeRegistryItem: (
    committeeId: string,
    updates: {
      committeeNameAm?: string;
      purposeAm?: string;
      members?: CommitteeMemberEntry[];
      notesAm?: string;
    }
  ) => Promise<void>;
  deleteCommitteeRegistryItem: (committeeId: string) => Promise<void>;
  addFamilyActivity: (
    activity: Omit<FamilyActivity, 'id' | 'recordedBy'>
  ) => Promise<void>;
  uploadFamilyMeetingMinute: (input: {
    familyId: FamilyId;
    slot: number;
    meetingDate: string;
    discussionTopic: string;
    attendanceNotes: string;
    compositionNotes: string;
    file: File;
  }) => Promise<void>;
  reviewFamilyMeetingMinute: (familyId: FamilyId, id: string) => Promise<void>;
  deleteFamilyMeetingMinute: (familyId: FamilyId, id: string) => Promise<void>;
  deleteFamilyActivity: (activityId: string) => Promise<void>;
  addFamilyMember: (input: {
    familyId: FamilyId;
    nameAm: string;
    gender: 'ወ' | 'ሴ';
    ethnicityAm: string;
    orgResponsibilityAm: string;
    monthlyContributionBirr: number;
    phone: string;
    joinedYear: string;
  }) => Promise<void>;
  updateFamilyMember: (
    memberId: string,
    updates: Partial<MemberProfile>
  ) => Promise<void>;
  deleteFamilyMember: (memberId: string) => Promise<void>;
  addExperienceMedia: (
    item: Omit<ExperienceMediaItem, 'id' | 'date' | 'authorName'>
  ) => Promise<void>;
  deleteExperienceMedia: (itemId: string) => Promise<void>;
  addFormRow: <K extends OfficialFormKey>(
    formKey: K,
    row: Omit<
      OfficialFormsState[K][number],
      'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
    >
  ) => Promise<void>;
  updateFormRow: <K extends OfficialFormKey>(
    formKey: K,
    rowId: string,
    updates: Partial<
      Omit<
        OfficialFormsState[K][number],
        'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
      >
    >
  ) => Promise<void>;
  approveFormRow: (
    formKey: OfficialFormKey,
    rowId: string,
    approved: boolean
  ) => Promise<void>;
  approveOfficialForm: (
    formKey: OfficialFormKey,
    approved: boolean,
    approveAllRows?: boolean
  ) => Promise<void>;
  bulkAddFormRows: <K extends OfficialFormKey>(
    formKey: K,
    rows: Array<
      Omit<
        OfficialFormsState[K][number],
        'id' | 'rowStatus' | 'approvedBy' | 'approvedDate'
      >
    >
  ) => Promise<void>;
  batchApproveFormRows: (
    formKey: OfficialFormKey,
    rowIds: string[],
    approved: boolean
  ) => Promise<void>;
  batchDeleteFormRows: (
    formKey: OfficialFormKey,
    rowIds: string[]
  ) => Promise<void>;
  deleteFormRow: (formKey: OfficialFormKey, rowId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const todayDate = getTodayIso();
  const [theme, setThemeState] = useState<Theme>(() => readTheme());
  const [currentAccount, setCurrentAccount] = useState<HibretAccount | null>(() => readStoredAuthAccount<HibretAccount>());
  const [accounts, setAccounts] = useState<HibretAccount[]>([]);
  const [loginDirectory, setLoginDirectory] = useState<LoginDirectoryAccount[]>([]);
  const [hasChairpersonPassword, setHasChairpersonPassword] = useState<boolean>(true);
  const [hasDocsVaultPassword, setHasDocsVaultPassword] = useState<boolean>(false);

  const [publicNewsPosts, setPublicNewsPosts] = useState<HibretNewsPost[]>([]);
  const [publicDocuments, setPublicDocuments] = useState<HibretDocument[]>([]);
  const [publicCalls, setPublicCalls] = useState<CallAnnouncement[]>([]);

  const [newsPosts, setNewsPosts] = useState<HibretNewsPost[]>([]);
  const [callAnnouncements, setCallAnnouncements] = useState<CallAnnouncement[]>([]);
  const [documents, setDocuments] = useState<HibretDocument[]>([]);
  const [sectorTasks, setSectorTasks] = useState<SectorTask[]>([]);
  const [committeeNotes, setCommitteeNotes] = useState<NewsCommitteeNote[]>([]);
  const [committees, setCommittees] = useState<CommitteeRegistryItem[]>([]);
  const [familyActivities, setFamilyActivities] = useState<FamilyActivity[]>([]);
  const [familyMeetingMinutes, setFamilyMeetingMinutes] = useState<FamilyMeetingMinute[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [experienceMedia, setExperienceMedia] = useState<ExperienceMediaItem[]>([]);
  const [forms, setForms] = useState<OfficialFormsState>(EMPTY_FORMS);
  const [formApprovals, setFormApprovals] = useState<
    Partial<Record<OfficialFormKey, FormApprovalStatus>>
  >({});
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const workspaceTicketRef = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  const refreshPublicAndDirectory = useCallback(async (options?: { fresh?: boolean }) => {
    const fresh = options?.fresh ?? false;
    if (fresh) clearApiReadCache();
    try {
      const [pub, dir] = await Promise.all([
        apiFetch<PublicPayload>('/api/public', { fresh }),
        apiFetch<DirectoryPayload>('/api/auth/directory', { fresh }),
      ]);
      setPublicNewsPosts(pub.newsPosts || []);
      setPublicDocuments(pub.publicDocuments || []);
      setPublicCalls(pub.callAnnouncements || []);
      setLoginDirectory(dir.accounts || []);
      setHasChairpersonPassword(Boolean(dir.hasChairpersonPassword));
      setHasDocsVaultPassword(Boolean(dir.hasDocsVaultPassword));
    } catch {
      // keep existing UI state if offline
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  const refreshWorkspace = useCallback(async (options?: { fresh?: boolean }) => {
    const fresh = options?.fresh ?? false;
    if (fresh) clearApiReadCache();
    // Each refresh gets a monotonic ticket; only the most recent request may
    // commit state. This guarantees a slow older GET can never overwrite the
    // fresh workspace returned immediately after a POST/PATCH/DELETE.
    const ticket = ++workspaceTicketRef.current;
    try {
      const ws = await apiFetch<WorkspacePayload>('/api/workspace', { fresh });
      if (ticket !== workspaceTicketRef.current) return;
      setCurrentAccount(ws.account);
      setStoredAuthAccount(ws.account);
      setHasDocsVaultPassword(Boolean(ws.hasDocsVaultPassword));
      setAccounts(ws.accounts || []);
      setNewsPosts(ws.newsPosts || []);
      setCallAnnouncements(ws.callAnnouncements || []);
      setDocuments(ws.documents || []);
      setSectorTasks(ws.sectorTasks || []);
      setCommitteeNotes(ws.committeeNotes || []);
      setCommittees(ws.committees || []);
      setFamilyActivities(ws.familyActivities || []);
      setFamilyMeetingMinutes(ws.familyMeetingMinutes || []);
      setMembers(ws.members || []);
      setExperienceMedia(ws.experienceMedia || []);
      setForms(ws.forms || EMPTY_FORMS);
      setFormApprovals(ws.formApprovals || {});
    } catch {
      // Keep session intact across refresh/transient network/CORS/server errors.
      // Only explicit logout clears auth state.
    }
  }, []);

  useEffect(() => {
    const restore = async () => {
      clearApiReadCache();
      await refreshPublicAndDirectory({ fresh: true });
      if (getAuthToken()) {
        await refreshWorkspace({ fresh: true });
      }
    };
    void restore();
  }, [refreshPublicAndDirectory, refreshWorkspace]);

  const isSupervisor =
    currentAccount?.role === 'CHAIRPERSON' ||
    currentAccount?.role === 'VICE_CHAIRPERSON';

  const isOversight =
    isSupervisor || Boolean(currentAccount?.hasHibretOversight);

  const toggleTheme = () =>
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));

  const bootstrapChairperson = async (password: string) => {
    try {
      const res = await apiFetch<{ token: string; account: HibretAccount }>(
        '/api/auth/bootstrap-chair',
        {
          method: 'POST',
          body: JSON.stringify({ password }),
        }
      );
      setAuthToken(res.token);
      setCurrentAccount(res.account);
      setStoredAuthAccount(res.account);
      setHasChairpersonPassword(true);
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true, account: res.account };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "ማስጀመር አልተቻለም።",
      };
    }
  };

  const loginWithAccount = async (input: {
    accountId?: string;
    password: string;
    targetType?: LoginTargetType;
    targetKey?: LoginTargetKey;
    expectedRole?: string;
    expectedSectorId?: CoordinatorSectorId;
    expectedCommitteeId?: NewsCommitteeId;
    expectedFamilyId?: FamilyId;
  }) => {
    try {
      const res = await apiFetch<{ token: string; account: HibretAccount }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      setAuthToken(res.token);
      setCurrentAccount(res.account);
      setStoredAuthAccount(res.account);
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true, account: res.account };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "መግባት አልተሳካም።",
      };
    }
  };

  const registerMemberAccount = async (input: {
    fullNameAm: string;
    familyId: FamilyId;
    memberId?: string;
    password: string;
    phone?: string;
  }) => {
    try {
      const res = await apiFetch<{ token: string; account: HibretAccount }>(
        '/api/auth/register-member',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      setAuthToken(res.token);
      setCurrentAccount(res.account);
      setStoredAuthAccount(res.account);
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true, account: res.account };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "ምዝገባው አልተሳካም።",
      };
    }
  };

  const logout = async (): Promise<void> => {
    // Revoke all server-side sessions for this account before clearing local state.
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Even if the server is unreachable, always clear the local session.
    }
    // Explicit logout only.
    setAuthToken(null);
    setStoredAuthAccount(null);
    setCurrentAccount(null);
    setAccounts([]);
    setNewsPosts([]);
    setCallAnnouncements([]);
    setDocuments([]);
    setSectorTasks([]);
    setCommitteeNotes([]);
    setCommittees([]);
    setFamilyActivities([]);
    setFamilyMeetingMinutes([]);
    setMembers([]);
    setExperienceMedia([]);
    setForms(EMPTY_FORMS);
    setFormApprovals({});
  };

  const createManagedAccount: AppContextValue['createManagedAccount'] = async (
    input
  ) => {
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "መለያ መፍጠር አልተቻለም።",
      };
    }
  };

  const updateManagedAccount: AppContextValue['updateManagedAccount'] = async (
    accountId,
    updates
  ) => {
    try {
      await apiFetch(`/api/accounts/${encodeURIComponent(accountId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "መለያውን ማዘመን አልተቻለም።",
      };
    }
  };

  const deleteManagedAccount: AppContextValue['deleteManagedAccount'] = async (
    accountId
  ) => {
    try {
      await apiFetch(`/api/accounts/${encodeURIComponent(accountId)}`, {
        method: 'DELETE',
      });
      clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "መለያውን መሰረዝ አልተቻለም።",
      };
    }
  };

  const updateOwnProfile: AppContextValue['updateOwnProfile'] = async (
    updates
  ) => {
    const res = await apiFetch<{ account: HibretAccount }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    setCurrentAccount(res.account);
    setStoredAuthAccount(res.account);
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const changePin: AppContextValue['changePin'] = async (
    currentPassword,
    newPassword
  ) => {
    try {
      const res = await apiFetch<{ ok: boolean; token?: string }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      // Older sessions are revoked server-side; adopt the fresh token for this session.
      if (res.token) setAuthToken(res.token);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "የይለፍ ቃል መቀየር አልተቻለም።",
      };
    }
  };

  const setupDocsVaultPassword: AppContextValue['setupDocsVaultPassword'] =
    async (password) => {
      try {
        await apiFetch('/api/auth/vault/setup', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
        setHasDocsVaultPassword(true);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "ማዘጋጀት አልተቻለም።",
        };
      }
    };

  const verifyDocsVaultPassword: AppContextValue['verifyDocsVaultPassword'] =
    async (password) => {
      try {
        await apiFetch('/api/auth/vault/verify', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "ፓስዎርዱ ትክክል አይደለም።";
        return {
          ok: false,
          needsSetup: !hasDocsVaultPassword,
          error: msg,
        };
      }
    };

  const changeDocsVaultPassword: AppContextValue['changeDocsVaultPassword'] =
    async (currentPassword, newPassword) => {
      try {
        await apiFetch('/api/auth/vault/change', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        setHasDocsVaultPassword(true);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "ፓስዎርዱን መቀየር አልተቻለም።",
        };
      }
    };

  const uploadFileToServer: AppContextValue['uploadFileToServer'] = async (
    file,
    options
  ) => {
    const res = await new Promise<{ url: string; fileName: string; mimeType: string; sizeBytes: number; sha256?: string }>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', options?.allowAnyType ? '/api/files?familyUpload=1' : '/api/files');
      request.withCredentials = true;
      request.timeout = 120000;
      const token = getAuthToken();
      if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
      request.setRequestHeader('Content-Type', 'application/octet-stream');
      request.setRequestHeader('X-Upload-File-Name', encodeURIComponent(file.name));
      request.setRequestHeader('X-Upload-Mime-Type', file.type || 'application/octet-stream');
      request.onload = () => {
        let payload: any = {};
        try { payload = JSON.parse(request.responseText || '{}'); } catch { /* handled below */ }
        if (request.status >= 200 && request.status < 300) {
          clearApiReadCache();
          resolve(payload);
        } else {
          reject(new Error(payload.error || `Upload failed (${request.status}).`));
        }
      };
      request.onerror = () => reject(new Error('Upload connection failed.'));
      request.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
      request.onabort = () => reject(new Error('Upload cancelled.'));
      request.send(file);
    });
    return { url: res.url, fileName: res.fileName, mimeType: res.mimeType, sizeBytes: res.sizeBytes, sha256: res.sha256 };
  };

  const addNewsPost: AppContextValue['addNewsPost'] = async (post) => {
    await apiFetch('/api/news', {
      method: 'POST',
      body: JSON.stringify(post),
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const toggleNewsPublic = async (postId: string, publishedToPublic: boolean) => {
    await apiFetch(`/api/news/${encodeURIComponent(postId)}/publish`, {
      method: 'PATCH',
      body: JSON.stringify({ publishedToPublic }),
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const deleteNewsPost = async (postId: string) => {
    await apiFetch(`/api/news/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const addCallAnnouncement: AppContextValue['addCallAnnouncement'] = async (
    call
  ) => {
    await apiFetch('/api/calls', {
      method: 'POST',
      body: JSON.stringify(call),
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const toggleCallPublic = async (
    callId: string,
    publishedToPublic: boolean
  ) => {
    await apiFetch(`/api/calls/${encodeURIComponent(callId)}/publish`, {
      method: 'PATCH',
      body: JSON.stringify({ publishedToPublic }),
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const deleteCallAnnouncement = async (callId: string) => {
    await apiFetch(`/api/calls/${encodeURIComponent(callId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const addDocument: AppContextValue['addDocument'] = async (doc) => {
    const res = await apiFetch<{ document?: HibretDocument }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(doc),
    });
    // Show the created record immediately from the POST response; background
    // workspace refresh reconciles any server-side fields without blocking UI.
    if (res.document) {
      const created = res.document;
      setDocuments((prev) =>
        prev.some((d) => d.id === created.id)
          ? prev.map((d) => (d.id === created.id ? created : d))
          : [created, ...prev]
      );
    }
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const approveDocument = async (docId: string) => {
    await apiFetch(`/api/documents/${encodeURIComponent(docId)}/approve`, {
      method: 'PATCH',
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const toggleDocumentPublic = async (docId: string, isPublic: boolean) => {
    await apiFetch(`/api/documents/${encodeURIComponent(docId)}/public`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublic }),
    });
    clearApiReadCache();
    await Promise.all([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const deleteDocument = async (docId: string) => {
    await apiFetch(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true }), refreshPublicAndDirectory({ fresh: true })]);
  };

  const addSectorTask: AppContextValue['addSectorTask'] = async (task) => {
    await apiFetch('/api/sector-tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const updateSectorTaskStatus = async (
    taskId: string,
    status: SectorTaskStatus
  ) => {
    await apiFetch(`/api/sector-tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addCommitteeNote: AppContextValue['addCommitteeNote'] = async (input) => {
    const res = await apiFetch<{ note?: NewsCommitteeNote }>('/api/committee-notes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (res.note) {
      const created = res.note;
      setCommitteeNotes((prev) =>
        prev.some((n) => n.id === created.id)
          ? prev.map((n) => (n.id === created.id ? created : n))
          : [created, ...prev]
      );
    }
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true })]);
  };

  const updateCommitteeNoteStatus: AppContextValue['updateCommitteeNoteStatus'] =
    async (noteId, status) => {
      await apiFetch(`/api/committee-notes/${encodeURIComponent(noteId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      clearApiReadCache();
    await refreshWorkspace({ fresh: true });
    };

  const deleteCommitteeNote = async (noteId: string) => {
    await apiFetch(`/api/committee-notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addCommitteeRegistryItem: AppContextValue['addCommitteeRegistryItem'] =
    async (input) => {
      await apiFetch('/api/committees', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      clearApiReadCache();
    await refreshWorkspace({ fresh: true });
    };

  const updateCommitteeRegistryItem: AppContextValue['updateCommitteeRegistryItem'] =
    async (committeeId, updates) => {
      await apiFetch(`/api/committees/${encodeURIComponent(committeeId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      clearApiReadCache();
    await refreshWorkspace({ fresh: true });
    };

  const deleteCommitteeRegistryItem = async (committeeId: string) => {
    await apiFetch(`/api/committees/${encodeURIComponent(committeeId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addFamilyActivity: AppContextValue['addFamilyActivity'] = async (
    activity
  ) => {
    await apiFetch(`/api/families/${activity.familyId}/activities`, {
      method: 'POST',
      body: JSON.stringify(activity),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const uploadFamilyMeetingMinute: AppContextValue['uploadFamilyMeetingMinute'] = async (input) => {
    const uploaded = await uploadFileToServer(input.file, { allowAnyType: true });
    const res = await apiFetch<{ record: FamilyMeetingMinute }>(`/api/families/${input.familyId}/meeting-minutes`, {
      method: 'POST',
      body: JSON.stringify({
        slot: input.slot,
        meetingDate: input.meetingDate,
        discussionTopic: input.discussionTopic,
        attendanceNotes: input.attendanceNotes,
        compositionNotes: input.compositionNotes,
        fileUrl: uploaded.url,
        fileName: uploaded.fileName,
        fileMimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.sizeBytes,
        sha256: uploaded.sha256,
      }),
    });
    if (res.record) {
      const created = res.record;
      setFamilyMeetingMinutes((prev) =>
        prev.some((m) => m.id === created.id)
          ? prev.map((m) => (m.id === created.id ? created : m))
          : [...prev, created]
      );
    }
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true })]);
  };

  const reviewFamilyMeetingMinute: AppContextValue['reviewFamilyMeetingMinute'] = async (familyId, id) => {
    const res = await apiFetch<{ record: FamilyMeetingMinute }>(`/api/families/${familyId}/meeting-minutes/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ secure: true }),
    });
    if (res.record) {
      const updated = res.record;
      setFamilyMeetingMinutes((prev) =>
        prev.some((m) => m.id === updated.id)
          ? prev.map((m) => (m.id === updated.id ? updated : m))
          : prev
      );
    }
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true })]);
  };

  const deleteFamilyMeetingMinute: AppContextValue['deleteFamilyMeetingMinute'] = async (familyId, id) => {
    await apiFetch(`/api/families/${familyId}/meeting-minutes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setFamilyMeetingMinutes((prev) => prev.filter((m) => m.id !== id));
    clearApiReadCache();
    await Promise.allSettled([refreshWorkspace({ fresh: true })]);
  };

  const deleteFamilyActivity = async (activityId: string) => {
    await apiFetch(`/api/family-activities/${encodeURIComponent(activityId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addFamilyMember: AppContextValue['addFamilyMember'] = async (input) => {
    await apiFetch(`/api/families/${input.familyId}/members`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    clearApiReadCache();
    await Promise.all([
      refreshWorkspace({ fresh: true }),
      refreshPublicAndDirectory({ fresh: true }),
    ]);
  };

  const updateFamilyMember: AppContextValue['updateFamilyMember'] = async (
    memberId,
    updates
  ) => {
    await apiFetch(`/api/members/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const deleteFamilyMember = async (memberId: string) => {
    await apiFetch(`/api/members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addExperienceMedia: AppContextValue['addExperienceMedia'] = async (
    item
  ) => {
    await apiFetch('/api/experience', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const deleteExperienceMedia = async (itemId: string) => {
    await apiFetch(`/api/experience/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const addFormRow: AppContextValue['addFormRow'] = async (formKey, row) => {
    await apiFetch(`/api/forms/${encodeURIComponent(formKey)}`, {
      method: 'POST',
      body: JSON.stringify({ row }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const updateFormRow: AppContextValue['updateFormRow'] = async (
    formKey,
    rowId,
    updates
  ) => {
    await apiFetch(
      `/api/forms/${encodeURIComponent(formKey)}/${encodeURIComponent(rowId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ row: updates }),
      }
    );
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const approveFormRow: AppContextValue['approveFormRow'] = async (
    formKey,
    rowId,
    approved
  ) => {
    await apiFetch(
      `/api/forms/${encodeURIComponent(formKey)}/${encodeURIComponent(rowId)}/approve`,
      {
        method: 'PATCH',
        body: JSON.stringify({ approved }),
      }
    );
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const approveOfficialForm: AppContextValue['approveOfficialForm'] = async (
    formKey,
    approved,
    approveAllRows = true
  ) => {
    await apiFetch(`/api/forms/${encodeURIComponent(formKey)}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ approved, approveAllRows }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const bulkAddFormRows: AppContextValue['bulkAddFormRows'] = async (
    formKey,
    rows
  ) => {
    await apiFetch(`/api/forms/${encodeURIComponent(formKey)}/bulk`, {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const batchApproveFormRows: AppContextValue['batchApproveFormRows'] = async (
    formKey,
    rowIds,
    approved
  ) => {
    await apiFetch(`/api/forms/${encodeURIComponent(formKey)}/batch-approve`, {
      method: 'PATCH',
      body: JSON.stringify({ rowIds, approved }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const batchDeleteFormRows: AppContextValue['batchDeleteFormRows'] = async (
    formKey,
    rowIds
  ) => {
    await apiFetch(`/api/forms/${encodeURIComponent(formKey)}/batch-delete`, {
      method: 'POST',
      body: JSON.stringify({ rowIds }),
    });
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  const deleteFormRow: AppContextValue['deleteFormRow'] = async (
    formKey,
    rowId
  ) => {
    await apiFetch(
      `/api/forms/${encodeURIComponent(formKey)}/${encodeURIComponent(rowId)}`,
      {
        method: 'DELETE',
      }
    );
    clearApiReadCache();
    await refreshWorkspace({ fresh: true });
  };

  return (
    <AppContext.Provider
      value={{
        currentAccount,
        accounts,
        loginDirectory,
        hasChairpersonPassword,
        hasDocsVaultPassword,
        publicNewsPosts,
        publicDocuments,
        publicCalls,
        newsPosts,
        callAnnouncements,
        documents,
        sectorTasks,
        committeeNotes,
        committees,
        familyActivities,
        familyMeetingMinutes,
        members,
        experienceMedia,
        forms,
        formApprovals,
        theme,
        todayDate,
        isSupervisor,
        isOversight,
        isLoadingData,
        toggleTheme,
        refreshPublicAndDirectory,
        refreshWorkspace,
        bootstrapChairperson,
        loginWithAccount,
        registerMemberAccount,
        logout,
        createManagedAccount,
        updateManagedAccount,
        deleteManagedAccount,
        updateOwnProfile,
        changePin,
        setupDocsVaultPassword,
        verifyDocsVaultPassword,
        changeDocsVaultPassword,
        uploadFileToServer,
        addNewsPost,
        toggleNewsPublic,
        deleteNewsPost,
        addCallAnnouncement,
        toggleCallPublic,
        deleteCallAnnouncement,
        addDocument,
        approveDocument,
        toggleDocumentPublic,
        deleteDocument,
        addSectorTask,
        updateSectorTaskStatus,
        addCommitteeNote,
        updateCommitteeNoteStatus,
        deleteCommitteeNote,
        addCommitteeRegistryItem,
        updateCommitteeRegistryItem,
        deleteCommitteeRegistryItem,
        uploadFamilyMeetingMinute,
        reviewFamilyMeetingMinute,
        deleteFamilyMeetingMinute,
        addFamilyActivity,
        deleteFamilyActivity,
        addFamilyMember,
        updateFamilyMember,
        deleteFamilyMember,
        addExperienceMedia,
        deleteExperienceMedia,
        addFormRow,
        updateFormRow,
        approveFormRow,
        approveOfficialForm,
        bulkAddFormRows,
        batchApproveFormRows,
        batchDeleteFormRows,
        deleteFormRow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

