import { useI18n } from '../i18n/I18nContext';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  LogIn,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePersistentImageUrl } from '../hooks/usePersistentImageUrl';
import {
  getHibretRoleLabelAm,
  HIBRET_FAMILIES_META,
  HIBRET_NEWS_COMMITTEES_META,
  HIBRET_SECTORS_META,
} from '../data/hibretUiMetadata';
import type {
  CoordinatorSectorId,
  FamilyId,
  HibretAccount,
  HibretRole,
  NewsCommitteeId,
} from '../types';
import type { AppSection } from './HomePage';
import { formatBirr } from '../utils/format';

interface AccountProfileProps {
  onNavigate?: (section: AppSection) => void;
  onOpenAuth?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ጽ';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

function generatePatternLoginCode(params: {
  role: HibretRole;
  sectorId?: CoordinatorSectorId;
  committeeId?: NewsCommitteeId;
  familyId?: FamilyId;
  accountId?: string;
}): string {
  let prefix = 'TH';
  if (params.role === 'VICE_CHAIRPERSON') prefix = 'VC';
  else if (params.role === 'CHAIRPERSON') prefix = 'CH';
  else if (params.role === 'COORDINATOR') {
    prefix =
      params.sectorId === 'politics'
        ? 'POL'
        : params.sectorId === 'organization'
          ? 'ORG'
          : 'FIN';
  } else if (params.role === 'NEWS_COMMITTEE_MEMBER') {
    const base =
      params.committeeId === 'politics_news'
        ? 'POL'
        : params.committeeId === 'organization_news'
          ? 'ORG'
          : 'FIN';
    const sub = params.accountId?.endsWith('-1') ? 'VC' : 'M';
    prefix = `${base}-${sub}`;
  } else if (params.role === 'FAMILY_CHAIR') {
    prefix = `FAM${params.familyId ?? 1}`;
  } else if (params.role === 'MEMBER') {
    prefix = `MEM${params.familyId ?? 1}`;
  }

  const buf = new Uint32Array(1);
  window.crypto.getRandomValues(buf);
  const digits = String(1000 + (buf[0] % 9000));
  return `${prefix}-${digits}`;
}

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image load failed'));
      img.onload = () => {
        const max = 320;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('no ctx'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function dataUrlToImageFile(dataUrl: string, fileName: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
}

export const AccountProfile: React.FC<AccountProfileProps> = ({
  onNavigate,
  onOpenAuth,
}) => {
  const { t: translateUi } = useI18n();
  const {
    currentAccount,
    accounts,
    isSupervisor,
    hasDocsVaultPassword,
    documents,
    sectorTasks,
    committeeNotes,
    familyActivities,
    members,
    updateOwnProfile,
    changePin,
    setupDocsVaultPassword,
    changeDocsVaultPassword,
    createManagedAccount,
    updateManagedAccount,
    deleteManagedAccount,
    uploadFileToServer,
  } = useApp();

  const [fullNameAm, setFullNameAm] = useState(
    currentAccount?.fullNameAm ?? ''
  );
  const [phone, setPhone] = useState(currentAccount?.phone ?? '');
  const [occupationAm, setOccupationAm] = useState(
    currentAccount?.occupationAm ?? ''
  );
  const [personalPlan, setPersonalPlan] = useState(
    currentAccount?.personalPlan ?? ''
  );
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(
    currentAccount?.avatarUrl
  );
  const avatarSrc = usePersistentImageUrl(avatarUrl);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const photoMenuRef = useRef<HTMLDivElement | null>(null);

  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [profileErrorMsg, setProfileErrorMsg] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  // Password change state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [pinSuccess, setPinSuccess] = useState('');

  // Documents Vault password state (Chairperson / Vice Chairperson only)
  const [vaultCurrPwd, setVaultCurrPwd] = useState('');
  const [vaultNewPwd, setVaultNewPwd] = useState('');
  const [vaultConfirmPwd, setVaultConfirmPwd] = useState('');
  const [showVaultCurrPwd, setShowVaultCurrPwd] = useState(false);
  const [showVaultNewPwd, setShowVaultNewPwd] = useState(false);
  const [vaultPwdError, setVaultPwdError] = useState('');
  const [vaultPwdSuccess, setVaultPwdSuccess] = useState('');

  // Supervisor Account Management state
  const [accSearch, setAccSearch] = useState('');
  const [accRoleFilter, setAccRoleFilter] = useState<'ALL' | HibretRole>('ALL');
  const [createAccOpen, setCreateAccOpen] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccRole, setNewAccRole] = useState<HibretRole>('COORDINATOR');
  const [newAccSectorId, setNewAccSectorId] =
    useState<CoordinatorSectorId>('politics');
  const [newAccCommitteeId, setNewAccCommitteeId] =
    useState<NewsCommitteeId>('politics_news');
  const [newAccFamilyId, setNewAccFamilyId] = useState<FamilyId>(1);
  const [newAccPhone, setNewAccPhone] = useState('');
  const [newAccOccupation, setNewAccOccupation] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [accMgmtMsg, setAccMgmtMsg] = useState('');
  const [accMgmtErr, setAccMgmtErr] = useState('');

  // Edit managed account modal
  const [editingAcc, setEditingAcc] = useState<HibretAccount | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccPhone, setEditAccPhone] = useState('');
  const [editAccOccupation, setEditAccOccupation] = useState('');
  const [editAccSectorId, setEditAccSectorId] =
    useState<CoordinatorSectorId>('politics');
  const [editAccCommitteeId, setEditAccCommitteeId] =
    useState<NewsCommitteeId>('politics_news');
  const [editAccFamilyId, setEditAccFamilyId] = useState<FamilyId>(1);
  const [editAccPassword, setEditAccPassword] = useState('');
  const [editAccPasswordConfirm, setEditAccPasswordConfirm] = useState('');

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!currentAccount) return;
    setFullNameAm(currentAccount.fullNameAm);
    setPhone(currentAccount.phone ?? '');
    setOccupationAm(currentAccount.occupationAm ?? '');
    setPersonalPlan(currentAccount.personalPlan ?? '');
    setAvatarUrl(currentAccount.avatarUrl);
    setProfileSavedMsg('');
    setProfileErrorMsg('');
    setAvatarError('');
  }, [currentAccount]);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    if (!photoMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        photoMenuRef.current &&
        !photoMenuRef.current.contains(event.target as Node)
      ) {
        setPhotoMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPhotoMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [photoMenuOpen]);

  const isMember = currentAccount?.role === 'MEMBER';
  const isNewsCommittee = currentAccount?.role === 'NEWS_COMMITTEE_MEMBER';

  const assignedSector = useMemo(() => {
    if (currentAccount?.role !== 'COORDINATOR') return undefined;
    return HIBRET_SECTORS_META.find((s) => s.id === currentAccount.sectorId);
  }, [currentAccount]);

  const assignedCommittee = useMemo(() => {
    if (currentAccount?.role !== 'NEWS_COMMITTEE_MEMBER') return undefined;
    return HIBRET_NEWS_COMMITTEES_META.find(
      (c) => c.id === currentAccount.committeeId
    );
  }, [currentAccount]);

  const assignedFamily = useMemo(() => {
    if (
      currentAccount?.role !== 'FAMILY_CHAIR' &&
      currentAccount?.role !== 'MEMBER'
    ) {
      return undefined;
    }
    return HIBRET_FAMILIES_META.find((f) => f.id === currentAccount.familyId);
  }, [currentAccount]);

  const linkedMember = useMemo(() => {
    if (!currentAccount) return undefined;
    if (currentAccount.memberId) {
      const byId = members.find((m) => m.id === currentAccount.memberId);
      if (byId) return byId;
    }
    const norm = currentAccount.fullNameAm.trim().replace(/\s+/g, ' ');
    return members.find(
      (m) =>
        m.nameAm.trim().replace(/\s+/g, ' ') === norm &&
        (!currentAccount.familyId || m.familyId === currentAccount.familyId)
    );
  }, [currentAccount, members]);

  const scopeStats = useMemo(() => {
    if (!currentAccount) {
      return { docs: 0, pending: 0, tasksOrActivities: 0, members: 0 };
    }
    if (isSupervisor) {
      return {
        docs: documents.length,
        pending: documents.filter((d) => d.status === 'PENDING').length,
        tasksOrActivities: sectorTasks.length + familyActivities.length,
        members: members.length,
      };
    }
    if (currentAccount.role === 'COORDINATOR') {
      const sDocs = documents.filter(
        (d) => d.scope === 'SECTOR' && d.sectorId === currentAccount.sectorId
      );
      const sTasks = sectorTasks.filter(
        (t) => t.sectorId === currentAccount.sectorId
      );
      return {
        docs: sDocs.length,
        pending: sDocs.filter((d) => d.status === 'PENDING').length,
        tasksOrActivities: sTasks.length,
        members: 0,
      };
    }
    if (currentAccount.role === 'NEWS_COMMITTEE_MEMBER') {
      const cDocs = documents.filter(
        (d) =>
          d.scope === 'COMMITTEE' && d.committeeId === currentAccount.committeeId
      );
      const cNotes = committeeNotes.filter(
        (n) => n.committeeId === currentAccount.committeeId
      );
      return {
        docs: cDocs.length,
        pending: cDocs.filter((d) => d.status === 'PENDING').length,
        tasksOrActivities: cNotes.length,
        members: 0,
      };
    }
    const fDocs =
      currentAccount.role === 'FAMILY_CHAIR'
        ? documents.filter(
            (d) => d.scope === 'FAMILY' && d.familyId === currentAccount.familyId
          )
        : [];
    const fActs = familyActivities.filter(
      (a) => a.familyId === currentAccount.familyId
    );
    const fMembers = members.filter(
      (m) => m.familyId === currentAccount.familyId
    );
    return {
      docs: fDocs.length,
      pending: fDocs.filter((d) => d.status === 'PENDING').length,
      tasksOrActivities: fActs.length,
      members: fMembers.length,
    };
  }, [
    currentAccount,
    isSupervisor,
    documents,
    sectorTasks,
    committeeNotes,
    familyActivities,
    members,
  ]);

  const filteredManagedAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accRoleFilter !== 'ALL' && a.role !== accRoleFilter) return false;
      if (!q) return true;
      const roleStr = getHibretRoleLabelAm(
        a.role,
        a.sectorId,
        a.committeeId,
        a.familyId
      );
      return `${a.fullNameAm} ${a.phone ?? ''} ${a.occupationAm ?? ''} ${roleStr}`
        .toLowerCase()
        .includes(q);
    });
  }, [accounts, accSearch, accRoleFilter]);

  if (!currentAccount) {
    return (
      <div className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-10 text-center space-y-4 shadow-[var(--shadow-card)]">
        <UserIcon className="mx-auto h-10 w-10 text-brand-primary" />
        <div className="space-y-1">
          <h1 className="font-display text-lg font-bold text-ink-light dark:text-ink-dark">
            {translateUi("የግል መገለጫ")}
          </h1>
          <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("መገለጫዎን ለማስተዳደር እና የግል የይለፍ ቃልዎን ለመቀየር እባክዎ መጀመሪያ ይግቡ።")}
          </p>
        </div>
        {onOpenAuth && (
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

  const roleLabel = getHibretRoleLabelAm(
    currentAccount.role,
    currentAccount.sectorId,
    currentAccount.committeeId,
    currentAccount.familyId
  );

  const openCamera = async () => {
    setAvatarError('');
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAvatarError(
        'ይህ መሣሪያ ወይም አሳሽ ቀጥታ ካሜራን አይደግፍም። እባክዎ ከፋይል ይምረጡ።'
      );
      return;
    }
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError(
        'የካሜራ ፈቃድ አልተገኘም ወይም ካሜራው ተዘግቷል። ከመሳሪያዎ ፋይል መምረጥ ይችላሉ።'
      );
    }
  };

  const closeCamera = () => {
    stopCameraStream();
    setCameraOpen(false);
    setCameraError('');
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = Math.floor((video.videoWidth - size) / 2);
    const sy = Math.floor((video.videoHeight - size) / 2);
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 320, 320);
    const captured = canvas.toDataURL('image/jpeg', 0.86);
    setAvatarError('');
    try {
      const file = await dataUrlToImageFile(captured, `profile-${currentAccount?.id || 'avatar'}.jpg`);
      const uploaded = await uploadFileToServer(file);
      await updateOwnProfile({
        fullNameAm,
        phone,
        occupationAm,
        personalPlan,
        avatarUrl: uploaded.url,
      });
      // Reflect the new photo only after it is durably saved on the server.
      setAvatarUrl(uploaded.url);
      setProfileSavedMsg('የመገለጫ ፎቶዎ ተቀምጧል።');
    } catch {
      setAvatarError('ፎቶውን ማስቀመጥ አልተቻለም።');
    }
    closeCamera();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError('');
    if (!file.type.startsWith('image/')) {
      setAvatarError('ምስል ብቻ መምረጥ ይችላሉ።');
      return;
    }
    try {
      const resizedDataUrl = await resizeImageFile(file);
      const resizedFile = await dataUrlToImageFile(
        resizedDataUrl,
        (file.name.replace(/\.[^.]+$/, '') || 'profile') + '.jpg'
      );
      const uploaded = await uploadFileToServer(resizedFile);
      await updateOwnProfile({
        fullNameAm,
        phone,
        occupationAm,
        personalPlan,
        avatarUrl: uploaded.url,
      });
      // Reflect the new photo only after it is durably saved on the server.
      setAvatarUrl(uploaded.url);
      setProfileSavedMsg('ፎቶዎ ተቀምጧል።');
    } catch {
      setAvatarError('ፎቶውን ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።');
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      await updateOwnProfile({
        fullNameAm,
        phone,
        occupationAm,
        personalPlan,
        avatarUrl: null,
      });
      // Clear the photo only after the server has removed it.
      setAvatarUrl(undefined);
      setProfileSavedMsg('የመገለጫ ፎቶዎ ተነስቷል።');
    } catch {
      setAvatarError('ፎቶውን ማንሳት አልተቻለም።');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedMsg('');
    setProfileErrorMsg('');
    try {
      let avatarToSave = avatarUrl;
      // Migrate legacy/base64 avatar into durable uploaded file storage.
      if (typeof avatarToSave === 'string' && avatarToSave.startsWith('data:image/')) {
        const file = await dataUrlToImageFile(avatarToSave, `profile-${currentAccount?.id || 'avatar'}.jpg`);
        const uploaded = await uploadFileToServer(file);
        avatarToSave = uploaded.url;
      }
      await updateOwnProfile({
        fullNameAm,
        phone,
        occupationAm,
        personalPlan,
        avatarUrl: avatarToSave,
      });
      if (avatarToSave) setAvatarUrl(avatarToSave);
      setProfileSavedMsg('መገለጫዎ ተቀምጧል።');
      setIsEditingProfile(false);
    } catch (err) {
      setProfileErrorMsg(
        err instanceof Error ? err.message : translateUi("መገለጫውን ማስቀመጥ አልተቻለም።")
      );
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinSuccess('');
    if (newPin !== confirmPin) {
      setPinError('አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።');
      return;
    }
    const res = await changePin(currentPin, newPin);
    if (!res.ok) {
      setPinError(res.error || 'የይለፍ ቃሉን መቀየር አልተቻለም።');
      return;
    }
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinSuccess('የግል የይለፍ ቃልዎ በተሳካ ሁኔታ ተቀይሯል።');
  };

  const handleVaultPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultPwdError('');
    setVaultPwdSuccess('');
    if (vaultNewPwd !== vaultConfirmPwd) {
      setVaultPwdError('አዲሱ የሰነዶች ማህደር የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።');
      return;
    }
    const res = hasDocsVaultPassword
      ? await changeDocsVaultPassword(vaultCurrPwd, vaultNewPwd)
      : await setupDocsVaultPassword(vaultNewPwd);

    if (!res.ok) {
      setVaultPwdError(res.error || 'የሰነዶች ማህደር የይለፍ ቃል ማዘመን አልተቻለም።');
      return;
    }
    setVaultCurrPwd('');
    setVaultNewPwd('');
    setVaultConfirmPwd('');
    setVaultPwdSuccess('የሰነዶች ማህደር የይለፍ ቃል በተሳካ ሁኔታ ተቀምጧል።');
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccMgmtErr('');
    setAccMgmtMsg('');
    const res = await createManagedAccount({
      fullNameAm: newAccName.trim(),
      role: newAccRole,
      sectorId: newAccRole === 'COORDINATOR' ? newAccSectorId : undefined,
      committeeId:
        newAccRole === 'NEWS_COMMITTEE_MEMBER' ? newAccCommitteeId : undefined,
      familyId:
        newAccRole === 'FAMILY_CHAIR' || newAccRole === 'MEMBER'
          ? newAccFamilyId
          : undefined,
      phone: newAccPhone.trim() || undefined,
      occupationAm: newAccOccupation.trim() || undefined,
      password: newAccPassword,
    });
    if (!res.ok) {
      setAccMgmtErr(res.error || 'መለያውን መፍጠር አልተቻለም።');
      return;
    }
    setNewAccName('');
    setNewAccPhone('');
    setNewAccOccupation('');
    setNewAccPassword('');
    setCreateAccOpen(false);
    setAccMgmtMsg('አዲሱ መለያ እና የግል የይለፍ ቃል በተሳካ ሁኔታ ተፈጥሯል።');
  };

  const openEditManaged = (acc: HibretAccount) => {
    setEditingAcc(acc);
    setEditAccName(acc.fullNameAm);
    setEditAccPhone(acc.phone ?? '');
    setEditAccOccupation(acc.occupationAm ?? '');
    setEditAccSectorId(acc.sectorId ?? 'politics');
    setEditAccCommitteeId(acc.committeeId ?? 'politics_news');
    setEditAccFamilyId(acc.familyId ?? 1);
    setEditAccPassword('');
    setEditAccPasswordConfirm('');
    setAccMgmtErr('');
  };

  const handleEditManagedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAcc) return;
    setAccMgmtErr('');
    setAccMgmtMsg('');
    if (
      editAccPassword.trim() &&
      editAccPassword.trim() !== editAccPasswordConfirm.trim()
    ) {
      setAccMgmtErr('የተገቡት የይለፍ ቃላት አንድ ዓይነት አይደሉም።');
      return;
    }
    const res = await updateManagedAccount(editingAcc.id, {
      fullNameAm: editAccName.trim(),
      phone: editAccPhone.trim() || undefined,
      occupationAm: editAccOccupation.trim() || undefined,
      sectorId:
        editingAcc.role === 'COORDINATOR' ? editAccSectorId : undefined,
      committeeId:
        editingAcc.role === 'NEWS_COMMITTEE_MEMBER'
          ? editAccCommitteeId
          : undefined,
      familyId:
        editingAcc.role === 'FAMILY_CHAIR' || editingAcc.role === 'MEMBER'
          ? editAccFamilyId
          : undefined,
      password: editAccPassword.trim() ? editAccPassword.trim() : undefined,
      confirmPassword: editAccPassword.trim()
        ? editAccPasswordConfirm.trim()
        : undefined,
    });
    if (!res.ok) {
      setAccMgmtErr(res.error || 'መለያውን ማዘመን አልተቻለም።');
      return;
    }
    setEditingAcc(null);
    setAccMgmtMsg('የተመረጠው መለያ መረጃ እና የይለፍ ቃል ተዘምኗል።');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink-light dark:text-ink-dark">
            {translateUi("የግል መገለጫ እና የመለያ ቅንብር")}
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted-light dark:text-ink-muted-dark">
            {translateUi("የግል መረጃዎን፣ የመገለጫ ፎቶዎን፣ የዕቅድ ማስታወሻዎን እና የግል የይለፍ ቃልዎን ያስተዳድሩ።")}
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
          {translateUi("የተመዘገበበት ቀን፦")}{' '}
          <span className="font-bold text-ink-light dark:text-ink-dark">
            {currentAccount.createdAt}
          </span>
        </div>
      </div>

      {/* Identity Banner */}
      <section className="overflow-visible rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-[var(--shadow-card)]">
        <div className="h-1.5 w-full rounded-t-[var(--radius-card)] bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
        <div className="p-4 sm:p-6 flex flex-col gap-5 sm:gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div
              ref={photoMenuRef}
              className="relative shrink-0 self-start sm:self-auto"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={currentAccount.fullNameAm}
                  className="h-24 w-24 sm:h-28 sm:w-28 rounded-full object-cover border-2 border-brand-primary/30 bg-slate-100 dark:bg-slate-800"
                />
              ) : (
                <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 border-brand-primary/30 bg-brand-primary text-white font-display text-2xl sm:text-3xl font-bold leading-relaxed">
                  {getInitials(currentAccount.fullNameAm)}
                </div>
              )}
              <button
                type="button"
                onClick={() => setPhotoMenuOpen((open) => !open)}
                aria-label="የመገለጫ ፎቶ ማርም"
                aria-expanded={photoMenuOpen}
                title="የመገለጫ ፎቶ ማርም"
                className="absolute -bottom-1 -right-1 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 bg-brand-primary text-white shadow-[var(--shadow-soft)] transition-colors hover:bg-brand-primary-hover cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              {photoMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full z-[70] mt-2 w-52 max-w-[calc(100vw-3rem)] rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark p-1.5 shadow-[var(--shadow-card)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPhotoMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-brand-primary dark:text-brand-primary-light" />
                    <span>{translateUi("ፎቶ ጫን")}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPhotoMenuOpen(false);
                      void openCamera();
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 shrink-0 text-brand-primary dark:text-brand-primary-light" />
                    <span>{translateUi("በካሜራ አንሳ")}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPhotoMenuOpen(false);
                        void handleRemoveAvatar();
                      }}
                      className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{translateUi("አንሳ")}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-2">
              <h2 className="font-display text-xl font-bold text-ink-light dark:text-ink-dark">
                {currentAccount.fullNameAm}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                <span className="inline-flex items-center gap-1.5 font-semibold text-brand-primary dark:text-brand-primary-light">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{roleLabel}</span>
                </span>
                {currentAccount.phone && currentAccount.phone !== '-' && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                    <span className="font-mono-tabular">
                      {currentAccount.phone}
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-brand-accent dark:text-brand-gold" />
                  <span className="font-mono-tabular">
                    {currentAccount.createdAt}
                  </span>
                </span>
              </div>

              <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                {isSupervisor
                  ? translateUi("የመዳረሻ ወሰን፦ ሙሉ የሕብረቱ እይታ (ዋና ሕብረት፣ 3ቱ ዘርፎች፣ 3ቱ የዜና ኮሚቴዎች፣ 4ቱ ቤተሰቦች እና ማጽደቂያ)")
                  : currentAccount.role === 'COORDINATOR'
                    ? `የመዳረሻ ወሰን፦ ${assignedSector?.nameAm ?? 'የተመደበ ዘርፍ'} እና ተያያዥ የዜና ኮሚቴ`
                    : isNewsCommittee
                      ? `የመዳረሻ ወሰን፦ ${assignedCommittee?.nameAm ?? 'የተመደበ የዜና ኮሚቴ'} ብቻ`
                      : currentAccount.role === 'FAMILY_CHAIR'
                        ? `የመዳረሻ ወሰን፦ ${assignedFamily?.nameAm ?? 'የተመደበ ቤተሰብ'} (የቤተሰብ አመራር)`
                        : `የመዳረሻ ወሰን፦ ${assignedFamily?.nameAm ?? 'የተመደበ ቤተሰብ'} (የግል አባል መለያ)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {avatarError && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {avatarError}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Columns */}
        <div className="space-y-6 lg:col-span-2">
          <section className="relative rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 sm:p-6 shadow-[var(--shadow-card)]">
            <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-2.5">
                <UserIcon className="h-5 w-5 text-brand-primary dark:text-brand-primary-light" />
                <div>
                  <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                    {translateUi("የግል መረጃ ማስተካከያ")}
                  </h2>
                  <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("ስም፣ ስልክ፣ ስራ እና የግል እቅድ መረጃዎን ያዘምኑ")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setPhotoMenuOpen(false); setProfileErrorMsg(''); setProfileSavedMsg(''); setIsEditingProfile((v) => !v); }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/15 px-4 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/10 cursor-pointer"
                aria-expanded={isEditingProfile}
                aria-controls="profile-edit-form"
              >
                <Edit3 className="h-4 w-4" />
                <span>{isEditingProfile ? translateUi("ዝጋ") : translateUi("ፕሮፋይል ኤዲት")}</span>
              </button>
            </div>

            {!isEditingProfile ? (
              <div className="mt-4 space-y-3">
                {profileSavedMsg && (
                  <div role="status" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{profileSavedMsg}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                  <div className="rounded-[var(--radius-control)] bg-slate-50 dark:bg-slate-900/40 p-3">
                    <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">{translateUi("ሙሉ ስም (ከአያት)")}</p>
                    <p className="mt-1 font-semibold text-ink-light dark:text-ink-dark break-words">{currentAccount.fullNameAm || '-'}</p>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-slate-50 dark:bg-slate-900/40 p-3">
                    <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">{translateUi("ስልክ ቁጥር")}</p>
                    <p className="mt-1 font-mono-tabular font-semibold text-ink-light dark:text-ink-dark break-words">{currentAccount.phone || '-'}</p>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-slate-50 dark:bg-slate-900/40 p-3">
                    <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">{translateUi("ሥራ / የትምህርት ዘርፍ")}</p>
                    <p className="mt-1 font-semibold text-ink-light dark:text-ink-dark break-words">{currentAccount.occupationAm || '-'}</p>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-slate-50 dark:bg-slate-900/40 p-3">
                    <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">{translateUi("የግል የአገልግሎት እቅድ ማስታወሻ")}</p>
                    <p className="mt-1 text-ink-light dark:text-ink-dark break-words whitespace-pre-wrap">{currentAccount.personalPlan || '-'}</p>
                  </div>
                </div>
                <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">{translateUi("ፎቶ/ምስል ለመቀየር ከላይ ባለው የፕሮፋይል ምስል ላይ «ኤዲት» ይጫኑ።")}</p>
              </div>
            ) : (
            <form
              id="profile-edit-form"
              onSubmit={(e) => void handleSaveProfile(e)}
              className="mt-5 space-y-4"
            >
              {profileErrorMsg && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  {profileErrorMsg}
                </div>
              )}
              {profileSavedMsg && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{profileSavedMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-dashed border-slate-300 dark:border-slate-700 p-3">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={currentAccount.fullNameAm}
                    className="h-12 w-12 shrink-0 rounded-full object-cover border border-brand-primary/30 bg-slate-100 dark:bg-slate-800"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-brand-primary/30 bg-brand-primary text-sm font-bold text-white">
                    {getInitials(currentAccount.fullNameAm)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የመገለጫ ፎቶ ማርም")}
                  </p>
                  <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                    {translateUi("ፎቶ ከመሣሪያዎ ይምረጡ (አማራጭ)")}
                  </p>
                  {avatarError && (
                    <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{avatarError}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/15 px-3 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary/10 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>{translateUi("ፎቶ ጫን")}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                    {translateUi("ሙሉ ስም (ከነአያት)")}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullNameAm}
                    onChange={(e) => setFullNameAm(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                    {translateUi("ስልክ ቁጥር")}
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+251-9..."
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                  {translateUi("የሥራ / የድርጅት ኃላፊነት")}
                </label>
                <input
                  type="text"
                  value={occupationAm}
                  onChange={(e) => setOccupationAm(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                  {translateUi("የግል የሕብረት ዕቅድና ማስታወሻ")}
                </label>
                <textarea
                  rows={3}
                  value={personalPlan}
                  onChange={(e) => setPersonalPlan(e.target.value)}
                  placeholder={translateUi("በቤተሰብና በዘርፍ እንቅስቃሴዎች ላይ የግል የትኩረት ዕቅድዎን ይጻፉ...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ይህ መረጃ በሁሉም የስርዓቱ ዘርፎች ላይ ይታያል")}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFullNameAm(currentAccount.fullNameAm ?? '');
                      setPhone(currentAccount.phone ?? '');
                      setOccupationAm(currentAccount.occupationAm ?? '');
                      setPersonalPlan(currentAccount.personalPlan ?? '');
                      setProfileErrorMsg('');
                      setIsEditingProfile(false);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    <span>{translateUi("ይቅር")}</span>
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors cursor-pointer shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    <span>{translateUi("መረጃውን አስቀምጥ")}</span>
                  </button>
                </div>
              </div>
            </form>
            )}
          </section>

          {/* Change Own Password */}
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 sm:p-6 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
              <KeyRound className="h-5 w-5 text-brand-rose dark:text-brand-rose-light" />
              <div>
                <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                  {translateUi("የመለያ ደህንነት — የግል የይለፍ ቃል መቀየሪያ")}
                </h2>
                <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  {translateUi("ቢያንስ 4 ቁምፊዎች ያለው የግል የይለፍ ቃል ይጠቀሙ።")}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handlePinSubmit(e)}
              className="mt-5 space-y-4"
            >
              {pinError && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  {translateUi(pinError)}
                </div>
              )}
              {pinSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{translateUi(pinSuccess)}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                    {translateUi("የአሁኑ የይለፍ ቃል")}
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPin ? "text" : "password"}
                      required
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPin((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={translateUi("የይለፍ ቃል አሳይ")}
                    >
                      {showCurrentPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                    {translateUi("አዲስ የይለፍ ቃል")}
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPin ? "text" : "password"}
                      required
                      minLength={8}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPin((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={translateUi("የይለፍ ቃል አሳይ")}
                    >
                      {showNewPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                    {translateUi("አዲሱን ያረጋግጡ")}
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPin ? "text" : "password"}
                      required
                      minLength={8}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPin((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={translateUi("የይለፍ ቃል አሳይ")}
                    >
                      {showConfirmPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-brand-primary bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light hover:bg-brand-primary-soft dark:hover:bg-brand-primary/20 transition-colors cursor-pointer"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{translateUi("የግል የይለፍ ቃል አዘምን")}</span>
                </button>
              </div>
            </form>
          </section>

          {isSupervisor && (
            <>
              {/* Docs Vault Password Management */}
              <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 sm:p-6 shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <Lock className="h-5 w-5 text-brand-primary dark:text-brand-primary-light" />
                  <div>
                    <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                      {hasDocsVaultPassword
                        ? translateUi("የሰነዶች ማህደር መክፈቻ የይለፍ ቃል (ለሰብሳቢና ምክትል ሰብሳቢ)")
                        : translateUi("የሰነዶች ማህደር መክፈቻ የይለፍ ቃል ማዘጋጃ")}
                    </h2>
                    <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                      {hasDocsVaultPassword
                        ? translateUi("ወደ ሕብረቱ ሰነዶች ማህደር መግቢያ የይለፍ ቃልን እዚህ መቀየር ይችላሉ።")
                        : translateUi("ገና የሰነዶች ማህደር የይለፍ ቃል ስላልተዘጋጀ እዚህ መጀመሪያ ያዘጋጁ።")}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleVaultPasswordSubmit(e)}
                  className="mt-5 space-y-4"
                >
                  {vaultPwdError && (
                    <div
                      role="alert"
                      className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                    >
                      {translateUi(vaultPwdError)}
                    </div>
                  )}
                  {vaultPwdSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{translateUi(vaultPwdSuccess)}</span>
                    </div>
                  )}

                  <div
                    className={`grid grid-cols-1 gap-4 ${
                      hasDocsVaultPassword ? "sm:grid-cols-3" : "sm:grid-cols-2"
                    }`}
                  >
                    {hasDocsVaultPassword && (
                      <div>
                        <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                          {translateUi("የአሁኑ የሰነዶች ማህደር የይለፍ ቃል")}
                        </label>
                        <div className="relative">
                          <input
                            type={showVaultCurrPwd ? "text" : "password"}
                            required
                            value={vaultCurrPwd}
                            onChange={(e) => setVaultCurrPwd(e.target.value)}
                            className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowVaultCurrPwd((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            aria-label={translateUi("የይለፍ ቃል አሳይ")}
                          >
                            {showVaultCurrPwd ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                        {hasDocsVaultPassword
                          ? translateUi("አዲስ የሰነዶች ማህደር የይለፍ ቃል")
                          : translateUi("የሰነዶች ማህደር የይለፍ ቃል (ቢያንስ 4 ቁምፊ)")}
                      </label>
                      <div className="relative">
                        <input
                          type={showVaultNewPwd ? "text" : "password"}
                          required
                          minLength={8}
                          value={vaultNewPwd}
                          onChange={(e) => setVaultNewPwd(e.target.value)}
                          className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowVaultNewPwd((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label={translateUi("የይለፍ ቃል አሳይ")}
                        >
                          {showVaultNewPwd ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark mb-1.5">
                        {translateUi("የይለፍ ቃሉን ያረጋግጡ")}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={vaultConfirmPwd}
                        onChange={(e) => setVaultConfirmPwd(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover transition-colors cursor-pointer"
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {hasDocsVaultPassword
                          ? translateUi("የሰነዶች የይለፍ ቃል አዘምን")
                          : translateUi("የሰነዶች የይለፍ ቃል አዘጋጅ")}
                      </span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Supervisor Account & Password Management */}
              <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-4 sm:p-6 shadow-[var(--shadow-card)] space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="h-5 w-5 text-brand-primary dark:text-brand-primary-light" />
                    <div>
                      <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                        {translateUi("የአመራር እና የመለያዎች አስተዳደር")}
                      </h2>
                      <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                        {translateUi("አንድ የይለፍ ቃል ለአንድ ሰው ብቻ — ለእያንዳንዱ ሰው ስም፣ ሚና እና የግል የይለፍ ቃል እዚህ ያስተዳድሩ።")}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccMgmtErr('');
                      setCreateAccOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 self-start rounded-[var(--radius-control)] bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{translateUi("አዲስ መለያ ፍጠር")}</span>
                  </button>
                </div>

                {accMgmtErr && (
                  <div
                    role="alert"
                    className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                  >
                    {translateUi(accMgmtErr)}
                  </div>
                )}
                {accMgmtMsg && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{translateUi(accMgmtMsg)}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={accSearch}
                      onChange={(e) => setAccSearch(e.target.value)}
                      placeholder={translateUi("መለያ በስም ወይም በሚና ፈልግ...")}
                      className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark py-1.5 pl-8 pr-3 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                  <select
                    value={accRoleFilter}
                    onChange={(e) =>
                      setAccRoleFilter(e.target.value as 'ALL' | HibretRole)
                    }
                    className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-light dark:bg-surface-dark px-3 py-1.5 text-xs text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  >
                    <option value="ALL">{translateUi("ሁሉም መለያዎች (")}{accounts.length})</option>
                    <option value="CHAIRPERSON">{translateUi("ዋና ሰብሳቢ")}</option>
                    <option value="VICE_CHAIRPERSON">{translateUi("ምክትል ሰብሳቢ")}</option>
                    <option value="COORDINATOR">{translateUi("የዘርፍ መለያዎች")}</option>
                    <option value="FAMILY_CHAIR">{translateUi("የቤተሰብ ሰብሳቢዎች")}</option>
                    <option value="MEMBER">{translateUi("የሕብረት አባላት")}</option>
                  </select>
                </div>

                <div className="space-y-2.5 sm:hidden">
                  {filteredManagedAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-slate-900/40 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink-light dark:text-ink-dark break-words">
                            {acc.fullNameAm}
                          </p>
                          {acc.phone && acc.phone !== '-' && (
                            <p className="font-mono-tabular text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                              {acc.phone}
                            </p>
                          )}
                        </div>
                        <span
                          className={`font-semibold text-xs ${
                            acc.hasPassword
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {acc.hasPassword
                            ? translateUi("✓ ተዘጋጅቷል")
                            : translateUi("ያልተዘጋጀ")}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                        {getHibretRoleLabelAm(
                          acc.role,
                          acc.sectorId,
                          acc.committeeId,
                          acc.familyId
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditManaged(acc)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3 text-brand-primary" />
                          <span>{translateUi("አስተካክል / የይለፍ ቃል ስጥ")}</span>
                        </button>
                        {acc.id !== currentAccount.id &&
                          acc.id !== 'acc-chair' && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteManagedAccount(acc.id).then(
                                  (r) => {
                                    if (!r.ok && r.error) {
                                      setAccMgmtErr(r.error);
                                    }
                                  }
                                )
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-3 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              aria-label={translateUi("መለያውን ሰርዝ")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden overflow-x-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 sm:block">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-light dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-ink-muted-light dark:text-ink-muted-dark">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">{translateUi("ሙሉ ስም")}</th>
                        <th className="px-3 py-2.5 font-semibold">{translateUi("የተመደበ ሚና")}</th>
                        <th className="px-3 py-2.5 font-semibold">{translateUi("የይለፍ ቃል")}</th>
                        <th className="px-3 py-2.5 font-semibold text-right">
                          {translateUi("እርምጃ")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredManagedAccounts.map((acc) => (
                        <tr
                          key={acc.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-2.5 font-medium text-ink-light dark:text-ink-dark whitespace-nowrap">
                            <div>{acc.fullNameAm}</div>
                            {acc.phone && acc.phone !== '-' && (
                              <div className="text-[11px] font-mono-tabular text-ink-muted-light dark:text-ink-muted-dark">
                                {acc.phone}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-ink-light dark:text-ink-dark">
                            <div>
                              {getHibretRoleLabelAm(
                                acc.role,
                                acc.sectorId,
                                acc.committeeId,
                                acc.familyId
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {acc.hasPassword ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {translateUi("✓ ተዘጋጅቷል")}
                              </span>
                            ) : (
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {translateUi("ያልተዘጋጀ")}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditManaged(acc)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3 text-brand-primary" />
                              <span>{translateUi("አስተካክል / የይለፍ ቃል ስጥ")}</span>
                            </button>
                            {acc.id !== currentAccount.id &&
                              acc.id !== 'acc-chair' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void deleteManagedAccount(acc.id).then(
                                      (r) => {
                                        if (!r.ok && r.error) {
                                          setAccMgmtErr(r.error);
                                        }
                                      }
                                    )
                                  }
                                  className="ml-1.5 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                                  aria-label={translateUi("መለያውን ሰርዝ")}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <section className="rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-5 shadow-[var(--shadow-card)] space-y-4">
            <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark border-b border-slate-200 dark:border-slate-800 pb-3">
              {translateUi("የኃላፊነት ወሰን እና ማጠቃለያ")}
            </h2>

            <div className="space-y-3 text-xs">
              {!isMember && (
                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface-light dark:bg-surface-dark p-3 border border-slate-200/70 dark:border-slate-800">
                  <span className="inline-flex items-center gap-2 text-ink-muted-light dark:text-ink-muted-dark">
                    <FileText className="h-4 w-4 text-brand-primary" />
                    <span>{translateUi("በወሰንዎ ውስጥ ያሉ ሰነዶች")}</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-ink-light dark:text-ink-dark">
                    {scopeStats.docs}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface-light dark:bg-surface-dark p-3 border border-slate-200/70 dark:border-slate-800">
                <span className="inline-flex items-center gap-2 text-ink-muted-light dark:text-ink-muted-dark">
                  <ClipboardList className="h-4 w-4 text-brand-accent dark:text-brand-gold" />
                  <span>
                    {currentAccount.role === 'FAMILY_CHAIR' || isMember
                      ? translateUi("የቤተሰብ እንቅስቃሴዎች")
                      : isNewsCommittee
                        ? translateUi("የዜና ኮሚቴ ማስታወሻዎች")
                        : translateUi("ተግባራት እና እንቅስቃሴዎች")}
                  </span>
                </span>
                <span className="font-mono-tabular font-bold text-ink-light dark:text-ink-dark">
                  {scopeStats.tasksOrActivities}
                </span>
              </div>

              {(isSupervisor ||
                currentAccount.role === 'FAMILY_CHAIR' ||
                isMember) && (
                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface-light dark:bg-surface-dark p-3 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-ink-muted-light dark:text-ink-muted-dark">
                    {isMember ? translateUi("የቤተሰቤ አባላት") : translateUi("የሚያስተዳድሩት አባላት")}
                  </span>
                  <span className="font-mono-tabular font-bold text-brand-primary dark:text-brand-primary-light">
                    {scopeStats.members}
                  </span>
                </div>
              )}

              {linkedMember && (
                <div className="rounded-[var(--radius-control)] bg-surface-light dark:bg-surface-dark border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <p className="font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የግል የአባልነት መረጃ")}
                  </p>
                  <div className="flex items-center justify-between text-ink-muted-light dark:text-ink-muted-dark">
                    <span>{translateUi("መለያ ኮድ")}</span>
                    <span className="font-mono-tabular font-semibold text-ink-light dark:text-ink-dark">
                      {linkedMember.memberCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-ink-muted-light dark:text-ink-muted-dark">
                    <span>{translateUi("ኃላፊነት")}</span>
                    <span className="font-semibold text-ink-light dark:text-ink-dark">
                      {linkedMember.orgResponsibilityAm ?? 'አባል'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-ink-muted-light dark:text-ink-muted-dark">
                    <span>{translateUi("ወርሃዊ መዋጮ")}</span>
                    <span className="font-mono-tabular font-semibold text-brand-primary dark:text-brand-primary-light">
                      {formatBirr(linkedMember.monthlyContributionBirr)}
                    </span>
                  </div>
                </div>
              )}

              {assignedFamily && (
                <div className="rounded-[var(--radius-control)] bg-brand-accent-soft/60 dark:bg-brand-gold/10 border border-brand-gold/30 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-brand-accent dark:text-brand-gold">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{assignedFamily.nameAm}</span>
                  </div>
                  {(assignedFamily.meetingDayAm ||
                    assignedFamily.meetingTimeAm ||
                    assignedFamily.meetingPlaceAm) && (
                    <p className="text-ink-muted-light dark:text-ink-muted-dark">
                      {translateUi("ሳምንታዊ መድረክ፦")} {assignedFamily.meetingDayAm}{' '}
                      {assignedFamily.meetingTimeAm} ·{' '}
                      {assignedFamily.meetingPlaceAm}
                    </p>
                  )}
                </div>
              )}

              {assignedSector && (
                <div className="rounded-[var(--radius-control)] bg-brand-primary-soft/60 dark:bg-brand-primary/15 border border-brand-primary/25 p-3 space-y-1">
                  <p className="font-semibold text-brand-primary dark:text-brand-primary-light">
                    {assignedSector.nameAm}
                  </p>
                  <p className="text-ink-muted-light dark:text-ink-muted-dark">
                    {assignedSector.descriptionAm}
                  </p>
                </div>
              )}

              {assignedCommittee && (
                <div className="rounded-[var(--radius-control)] bg-brand-primary-soft/60 dark:bg-brand-primary/15 border border-brand-primary/25 p-3 space-y-1">
                  <p className="font-semibold text-brand-primary dark:text-brand-primary-light">
                    {assignedCommittee.nameAm}
                  </p>
                  <p className="text-ink-muted-light dark:text-ink-muted-dark">
                    {assignedCommittee.descriptionAm}
                  </p>
                </div>
              )}
            </div>

            {onNavigate && (
              <div className="pt-2 space-y-2">
                {isSupervisor && (
                  <button
                    type="button"
                    onClick={() => onNavigate('main_hibret')}
                    className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-rose py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{translateUi("የሰነዶች ማህደር ክፈት (በይለፍ ቃል)")}</span>
                  </button>
                )}
                {(isSupervisor ||
                  currentAccount.role === 'COORDINATOR' ||
                  isNewsCommittee) && (
                  <button
                    type="button"
                    onClick={() => onNavigate('sectors')}
                    className="w-full rounded-[var(--radius-control)] bg-brand-primary py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                  >
                    {isNewsCommittee
                      ? translateUi("ወደ የዜና ኮሚቴዬ ገጽ ሂድ")
                      : translateUi("ወደ ዘርፎች ማህደር ሂድ")}
                  </button>
                )}
                {(isSupervisor ||
                  currentAccount.role === 'FAMILY_CHAIR' ||
                  isMember) && (
                  <button
                    type="button"
                    onClick={() => onNavigate('families')}
                    className="w-full rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft dark:bg-brand-primary/20 py-2 text-xs font-semibold text-brand-primary dark:text-brand-primary-light cursor-pointer"
                  >
                    {isMember
                      ? translateUi("ወደ ቤተሰቤ ገጽ ሂድ")
                      : translateUi("ወደ ቤተሰቦች ማህደር ሂድ")}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Create Managed Account Modal */}
      {createAccOpen && (
        <div
          className="phone-sheet fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCreateAccOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark flex items-center gap-2">
                <Plus className="h-4 w-4 text-brand-primary" />
                <span>{translateUi("አዲስ መለያ እና የግል የይለፍ ቃል መፍጠሪያ")}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCreateAccOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleCreateAccountSubmit(e)}
              className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto"
            >
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ሙሉ ስም (ከነአያት)")}
                </label>
                <input
                  type="text"
                  required
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("የኃላፊነት ሚና")}
                </label>
                <select
                  value={newAccRole}
                  onChange={(e) => setNewAccRole(e.target.value as HibretRole)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                >
                  <option value="COORDINATOR">{translateUi("የዘርፍ መለያ")}</option>
                  <option value="FAMILY_CHAIR">{translateUi("የቤተሰብ ሰብሳቢ")}</option>
                  <option value="VICE_CHAIRPERSON">{translateUi("ምክትል ሰብሳቢ")}</option>
                  <option value="MEMBER">{translateUi("የሕብረት አባል")}</option>
                </select>
              </div>

              {newAccRole === 'COORDINATOR' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት ዘርፍ")}
                  </label>
                  <select
                    value={newAccSectorId}
                    onChange={(e) =>
                      setNewAccSectorId(e.target.value as CoordinatorSectorId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_SECTORS_META.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {newAccRole === 'NEWS_COMMITTEE_MEMBER' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት የዜና ኮሚቴ")}
                  </label>
                  <select
                    value={newAccCommitteeId}
                    onChange={(e) =>
                      setNewAccCommitteeId(e.target.value as NewsCommitteeId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_NEWS_COMMITTEES_META.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(newAccRole === 'FAMILY_CHAIR' || newAccRole === 'MEMBER') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት ቤተሰብ")}
                  </label>
                  <select
                    value={newAccFamilyId}
                    onChange={(e) =>
                      setNewAccFamilyId(Number(e.target.value) as FamilyId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_FAMILIES_META.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ስልክ ቁጥር (አማራጭ)")}
                  </label>
                  <input
                    type="text"
                    value={newAccPhone}
                    onChange={(e) => setNewAccPhone(e.target.value)}
                    placeholder="+251-9..."
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሥራ ኃላፊነት (አማራጭ)")}
                  </label>
                  <input
                    type="text"
                    value={newAccOccupation}
                    onChange={(e) => setNewAccOccupation(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block min-w-0 flex-1 text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የግል የይለፍ ቃል (ለዚህ ሰው ብቻ — ቢያንስ 4 ቁምፊ)")}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewAccPassword(
                        generatePatternLoginCode({
                          role: newAccRole,
                          sectorId: newAccSectorId,
                          committeeId: newAccCommitteeId,
                          familyId: newAccFamilyId,
                        })
                      )
                    }
                    className="text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                  >
                    {translateUi("ልዩ ኮድ ፍጠር")}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={newAccPassword}
                  onChange={(e) => setNewAccPassword(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-ink-light dark:text-ink-dark"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateAccOpen(false)}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                <button
                  type="submit"
                  className="rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                >
                  {translateUi("መለያውን ፍጠር")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Managed Account & Assign/Reset Individual Password Modal */}
      {editingAcc && (
        <div
          className="phone-sheet fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingAcc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("መለያ ማስተካከያ እና የግል የይለፍ ቃል መስጫ")}
              </h3>
              <button
                type="button"
                onClick={() => setEditingAcc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleEditManagedSubmit(e)}
              className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto"
            >
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  {translateUi("ሙሉ ስም")}
                </label>
                <input
                  type="text"
                  required
                  value={editAccName}
                  onChange={(e) => setEditAccName(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-ink-light dark:text-ink-dark"
                />
              </div>

              {editingAcc.role === 'COORDINATOR' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት ዘርፍ")}
                  </label>
                  <select
                    value={editAccSectorId}
                    onChange={(e) =>
                      setEditAccSectorId(e.target.value as CoordinatorSectorId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_SECTORS_META.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editingAcc.role === 'NEWS_COMMITTEE_MEMBER' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት የዜና ኮሚቴ")}
                  </label>
                  <select
                    value={editAccCommitteeId}
                    onChange={(e) =>
                      setEditAccCommitteeId(e.target.value as NewsCommitteeId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_NEWS_COMMITTEES_META.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(editingAcc.role === 'FAMILY_CHAIR' ||
                editingAcc.role === 'MEMBER') && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የተመደበበት ቤተሰብ")}
                  </label>
                  <select
                    value={editAccFamilyId}
                    onChange={(e) =>
                      setEditAccFamilyId(Number(e.target.value) as FamilyId)
                    }
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  >
                    {HIBRET_FAMILIES_META.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nameAm}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("ስልክ ቁጥር")}
                  </label>
                  <input
                    type="text"
                    value={editAccPhone}
                    onChange={(e) => setEditAccPhone(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("የሥራ ኃላፊነት")}
                  </label>
                  <input
                    type="text"
                    value={editAccOccupation}
                    onChange={(e) => setEditAccOccupation(e.target.value)}
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-ink-light dark:text-ink-dark"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block min-w-0 flex-1 text-xs font-semibold text-ink-light dark:text-ink-dark">
                    {translateUi("አዲስ የግል የይለፍ ቃል (ባዶ ከሆነ ነባሩ አይቀየርም)")}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditAccPassword(
                        generatePatternLoginCode({
                          role: editingAcc.role,
                          sectorId: editAccSectorId,
                          committeeId: editAccCommitteeId,
                          familyId: editAccFamilyId,
                          accountId: editingAcc.id,
                        })
                      )
                    }
                    className="text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light hover:underline cursor-pointer"
                  >
                    {translateUi("ልዩ ኮድ ፍጠር")}
                  </button>
                </div>
                <input
                  type="password"
                  minLength={8}
                  maxLength={128}
                  value={editAccPassword}
                  onChange={(e) => setEditAccPassword(e.target.value)}
                  placeholder={translateUi("የይለፍ ቃል ለመስጠት ወይም ለመቀየር...")}
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-ink-light dark:text-ink-dark"
                />
                {editAccPassword.trim() && (
                  <input
                    type="password"
                    minLength={8}
                    maxLength={128}
                    value={editAccPasswordConfirm}
                    onChange={(e) => setEditAccPasswordConfirm(e.target.value)}
                    placeholder={translateUi("አዲሱን የይለፍ ቃል እንደገና ያረጋግጡ...")}
                    className="mt-2 w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-tabular text-ink-light dark:text-ink-dark"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAcc(null)}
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

      {/* Live Camera Modal */}
      {cameraOpen && (
        <div
          className="phone-sheet fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={closeCamera}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark shadow-2xl"
          >
            <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 className="font-display text-sm font-bold text-ink-light dark:text-ink-dark">
                {translateUi("በካሜራ የመገለጫ ፎቶ አንሳ")}
              </h3>
              <button
                type="button"
                onClick={closeCamera}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={translateUi("ዝጋ")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {cameraError ? (
                <p className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                  {cameraError}
                </p>
              ) : (
                <div className="overflow-hidden rounded-lg bg-black aspect-square">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeCamera}
                  className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark cursor-pointer"
                >
                  {translateUi("ይቅር")}
                </button>
                {!cameraError && (
                  <button
                    type="button"
                    onClick={() => void captureFromCamera()}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-primary-hover cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{translateUi("ፎቶ አንሳ እና አስቀምጥ")}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};




