import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  HIBRET_FAMILIES_META,
  HIBRET_SECTORS_META,
} from '../../data/hibretSeedData';
import type {
  CoordinatorSectorId,
  FamilyId,
  HibretAccount,
} from '../../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess?: (account: HibretAccount) => void;
}

type AccessCategory =
  | 'CHAIRPERSON'
  | 'VICE_CHAIRPERSON'
  | 'COORDINATOR'
  | 'FAMILY_CHAIR';

const SECTOR_BUTTON_LABELS: Record<CoordinatorSectorId, string> = {
  politics: 'ፖለቲካ ዘርፍ',
  organization: 'አደረጃጀት ዘርፍ',
  finance: 'ፋይናንስ ዘርፍ',
};

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
}) => {
  const {
    loginDirectory,
    hasChairpersonPassword,
    bootstrapChairperson,
    loginWithAccount,
  } = useApp();

  const [category, setCategory] = useState<AccessCategory>('CHAIRPERSON');
  const [selectedSectorId, setSelectedSectorId] =
    useState<CoordinatorSectorId>('politics');
  const [selectedFamilyId, setSelectedFamilyId] = useState<FamilyId | null>(null);
  const [openGroup, setOpenGroup] = useState<'chair' | 'sectors' | 'families' | null>('chair');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // First-run Chairperson password setup state
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setError('');
      setOpenGroup('chair');
    }
  }, [isOpen]);

  const matchingAccounts = useMemo(() => {
    return loginDirectory.filter((acc) => {
      if (category === 'CHAIRPERSON') return acc.role === 'CHAIRPERSON';
      if (category === 'VICE_CHAIRPERSON')
        return acc.role === 'VICE_CHAIRPERSON';
      if (category === 'COORDINATOR')
        return acc.role === 'COORDINATOR' && acc.sectorId === selectedSectorId;
      if (category === 'FAMILY_CHAIR') {
        if (!selectedFamilyId) return false;
        return acc.role === 'FAMILY_CHAIR' && acc.familyId === selectedFamilyId;
      }
      return false;
    });
  }, [loginDirectory, category, selectedSectorId, selectedFamilyId]);

  const selectedAccount = matchingAccounts[0];
  const selectedFamily = useMemo(
    () => HIBRET_FAMILIES_META.find((fam) => fam.id === selectedFamilyId) ?? null,
    [selectedFamilyId]
  );
  const selectedSector = useMemo(
    () => HIBRET_SECTORS_META.find((sec) => sec.id === selectedSectorId) ?? null,
    [selectedSectorId]
  );

  const selectedChairLabel =
    category === 'CHAIRPERSON'
      ? 'ዋና ሰብሳቢ'
      : category === 'VICE_CHAIRPERSON'
        ? 'ምክትል ሰብሳቢ'
        : null;
  const selectedSectorLabel =
    category === 'COORDINATOR' && selectedSector
      ? SECTOR_BUTTON_LABELS[selectedSector.id]
      : null;
  const selectedFamilyLabel =
    category === 'FAMILY_CHAIR' && selectedFamily ? selectedFamily.nameAm : null;

  const toggleGroup = (group: 'chair' | 'sectors' | 'families') => {
    setOpenGroup((current) => (current === group ? null : group));
    setError('');
  };

  if (!isOpen) return null;

  const selectRole = (
    nextCategory: AccessCategory,
    opts?: { sectorId?: CoordinatorSectorId; familyId?: FamilyId }
  ) => {
    setCategory(nextCategory);
    if (opts?.sectorId) setSelectedSectorId(opts.sectorId);
    if (opts?.familyId) setSelectedFamilyId(opts.familyId);
    setOpenGroup(null);
    setPassword('');
    setError('');
  };

  const handleBootstrapChair = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword.length < 6) {
      setError('የዋና ሰብሳቢ የይለፍ ቃል ቢያንስ 6 ቁምፊዎች መሆን አለበት።');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('የይለፍ ቃሉ እና ማረጋገጫው አይመሳሰሉም።');
      return;
    }
    setSubmitting(true);
    const res = await bootstrapChairperson(setupPassword);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'የመጀመሪያ የይለፍ ቃል ማዘጋጀት አልተቻለም።');
      return;
    }
    setSetupPassword('');
    setSetupConfirm('');
    if (res.account) onAuthSuccess?.(res.account);
    onClose();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedAccount) {
      setError('ለተመረጠው ክፍል የተመዘገበ መለያ የለም።');
      return;
    }
    setSubmitting(true);
    const res = await loginWithAccount({
      accountId: selectedAccount.id,
      password,
      expectedRole: category,
      expectedSectorId:
        category === 'COORDINATOR' ? selectedSectorId : undefined,
      expectedFamilyId:
        category === 'FAMILY_CHAIR' ? selectedFamilyId ?? undefined : undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'መግባት አልተቻለም።');
      return;
    }
    setPassword('');
    if (res.account) onAuthSuccess?.(res.account);
    onClose();
  };

  const btnCls = (active: boolean) =>
    `tap-target rounded-[var(--radius-control)] border px-3 py-2.5 text-[13px] font-semibold text-center transition-colors cursor-pointer ${
      active
        ? 'border-brand-primary bg-brand-primary text-white shadow-xs'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:border-brand-primary/50 hover:bg-brand-primary-soft/50 dark:hover:bg-slate-800'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark shadow-2xl"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />

        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.webp"
              alt="ጽናት ሕብረት"
              className="h-9 w-9 rounded-full object-cover bg-white border border-slate-200 dark:border-slate-700"
            />
            <div>
              <h2 className="font-display text-base font-bold text-ink-light dark:text-ink-dark">
                {!hasChairpersonPassword
                  ? 'የዋና ሰብሳቢ መለያ ማስጀመሪያ'
                  : 'መግቢያ'}
              </h2>
              <p className="text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                ወረዳ 12 «ጽናት ሕብረት»
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-target inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="ዝጋ"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 max-h-[84vh] overflow-y-auto">
          {!hasChairpersonPassword ? (
            <form onSubmit={handleBootstrapChair} className="space-y-4">
              <div className="rounded-[var(--radius-control)] border border-brand-primary/30 bg-brand-primary-soft/60 dark:bg-brand-primary/15 p-3 text-xs font-semibold text-brand-primary dark:text-brand-primary-light">
                የዋና ሰብሳቢ መጀመሪያ የይለፍ ቃል ያዘጋጁ።
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  የዋና ሰብሳቢ የይለፍ ቃል (ቢያንስ 6 ቁምፊ)
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="የይለፍ ቃል..."
                    className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 pl-9 pr-10 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetupPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showSetupPassword ? 'ደብቅ' : 'አሳይ'}
                  >
                    {showSetupPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink-light dark:text-ink-dark">
                  የይለፍ ቃሉን ያረጋግጡ
                </label>
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  placeholder="በድጋሚ ያስገቡ..."
                  className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-[var(--radius-control)] bg-brand-primary py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'በማስጀመር ላይ...' : 'አዘጋጅተው ይግቡ'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-2">
                {/* ሰብሳቢ */}
                <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroup('chair')}
                    aria-expanded={openGroup === 'chair'}
                    aria-controls="chair-selector-options"
                    className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer ${
                      selectedChairLabel
                        ? 'bg-brand-primary text-white'
                        : 'text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className={selectedChairLabel ? 'text-white' : 'text-ink-light dark:text-ink-dark'}>ሰብሳቢ</span>
                    <span className="ml-auto flex items-center gap-2 min-w-0">
                      <span className={`truncate text-[12px] leading-[1.65] ${selectedChairLabel ? 'text-white/90' : 'text-ink-muted-light dark:text-ink-muted-dark'}`}>
                        {selectedChairLabel ?? 'ይምረጡ...'}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${openGroup === 'chair' ? 'rotate-180' : ''} ${selectedChairLabel ? 'text-white/90' : 'text-slate-500'}`} />
                    </span>
                  </button>
                  <div
                    id="chair-selector-options"
                    className={`grid transition-all duration-200 ease-out ${openGroup === 'chair' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                  >
                    <div className="overflow-hidden border-t border-slate-200 dark:border-slate-700">
                      {([
                        { id: 'CHAIRPERSON' as const, label: 'ዋና ሰብሳቢ' },
                        { id: 'VICE_CHAIRPERSON' as const, label: 'ምክትል ሰብሳቢ' },
                      ]).map((opt) => {
                        const isActive = category === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => selectRole(opt.id)}
                            className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer border-b last:border-b-0 border-slate-100 dark:border-slate-800 ${
                              isActive
                                ? 'bg-brand-primary text-white'
                                : 'bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {isActive && <span className="text-[11px] font-bold text-white/90">ተመርጧል</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ዘርፎች */}
                <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroup('sectors')}
                    aria-expanded={openGroup === 'sectors'}
                    aria-controls="sector-selector-options"
                    className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer ${
                      selectedSectorLabel
                        ? 'bg-brand-primary text-white'
                        : 'text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className={selectedSectorLabel ? 'text-white' : 'text-ink-light dark:text-ink-dark'}>ዘርፎች</span>
                    <span className="ml-auto flex items-center gap-2 min-w-0">
                      <span className={`truncate text-[12px] leading-[1.65] ${selectedSectorLabel ? 'text-white/90' : 'text-ink-muted-light dark:text-ink-muted-dark'}`}>
                        {selectedSectorLabel ?? 'ዘርፍ ይምረጡ...'}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${openGroup === 'sectors' ? 'rotate-180' : ''} ${selectedSectorLabel ? 'text-white/90' : 'text-slate-500'}`} />
                    </span>
                  </button>
                  <div
                    id="sector-selector-options"
                    className={`grid transition-all duration-200 ease-out ${openGroup === 'sectors' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                  >
                    <div className="overflow-hidden border-t border-slate-200 dark:border-slate-700">
                      {HIBRET_SECTORS_META.map((sec) => {
                        const isActive = category === 'COORDINATOR' && selectedSectorId === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => selectRole('COORDINATOR', { sectorId: sec.id })}
                            className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer border-b last:border-b-0 border-slate-100 dark:border-slate-800 ${
                              isActive
                                ? 'bg-brand-primary text-white'
                                : 'bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{SECTOR_BUTTON_LABELS[sec.id]}</span>
                            {isActive && <span className="text-[11px] font-bold text-white/90">ተመርጧል</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ቤተሰቦች */}
                <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroup('families')}
                    aria-haspopup="listbox"
                    aria-expanded={openGroup === 'families'}
                    aria-controls="family-selector-options"
                    className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer ${
                      selectedFamilyLabel
                        ? 'bg-brand-primary text-white'
                        : 'text-ink-light dark:text-ink-dark hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className={selectedFamilyLabel ? 'text-white' : 'text-ink-light dark:text-ink-dark'}>ቤተሰቦች</span>
                    <span className="ml-auto flex items-center gap-2 min-w-0">
                      <span className={`truncate text-[12px] leading-[1.65] ${selectedFamilyLabel ? 'text-white/90' : 'text-ink-muted-light dark:text-ink-muted-dark'}`}>
                        {selectedFamilyLabel ?? 'ቤተሰብ ይምረጡ...'}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${openGroup === 'families' ? 'rotate-180' : ''} ${selectedFamilyLabel ? 'text-white/90' : 'text-slate-500'}`} />
                    </span>
                  </button>

                  <div
                    id="family-selector-options"
                    role="listbox"
                    aria-label="ቤተሰቦች"
                    className={`grid transition-all duration-200 ease-out ${
                      openGroup === 'families' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden border-t border-slate-200 dark:border-slate-700">
                      {HIBRET_FAMILIES_META.map((fam) => {
                        const isActive =
                          category === 'FAMILY_CHAIR' && selectedFamilyId === fam.id;
                        return (
                          <button
                            key={fam.id}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onClick={() => selectRole('FAMILY_CHAIR', { familyId: fam.id })}
                            className={`flex w-full items-center justify-between gap-3 px-4 min-h-[48px] py-2.5 text-[14px] leading-[1.65] font-semibold text-left transition-colors cursor-pointer border-b last:border-b-0 border-slate-100 dark:border-slate-800 ${
                              isActive
                                ? 'bg-brand-primary text-white'
                                : 'bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{fam.nameAm}</span>
                            {isActive && (
                              <span className="text-[11px] font-bold text-white/90">ተመርጧል</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[var(--radius-control)] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {category === 'FAMILY_CHAIR' && !selectedFamilyId ? (
                <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  እባክዎ ከላይ ከቤተሰቦች ዝርዝር ውስጥ ቤተሰብ ይምረጡ።
                </div>
              ) : !selectedAccount ? (
                <div className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark p-3 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  ለዚህ ክፍል የተመዘገበ መለያ የለም። ዋና ሰብሳቢውን ያነጋግሩ።
                </div>
              ) : !selectedAccount.hasPassword ? (
                <div className="rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    ለዚህ ክፍል የጋራ የመግቢያ ኮድ ገና አልተመደበም። ዋና ወይም
                    ምክትል ሰብሳቢ ኮዱን መመደብ ይችላሉ።
                  </span>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="hibret-password-input"
                      className="block text-xs font-semibold text-ink-light dark:text-ink-dark"
                    >
                      {category === 'CHAIRPERSON'
                        ? 'የዋና ሰብሳቢ የይለፍ ቃል'
                        : category === 'VICE_CHAIRPERSON'
                          ? 'የምክትል ሰብሳቢ የይለፍ ቃል'
                          : category === 'COORDINATOR'
                            ? `የ${selectedSector ? SECTOR_BUTTON_LABELS[selectedSector.id] : 'ዘርፉ'} የይለፍ ቃል`
                            : `የ${selectedFamily?.nameAm ?? 'ቤተሰቡ'} የይለፍ ቃል`}
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="hibret-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          category === 'CHAIRPERSON' ||
                          category === 'VICE_CHAIRPERSON'
                            ? 'የይለፍ ቃልዎን ያስገቡ...'
                            : 'የክፍሉን የጋራ የይለፍ ቃል ያስገቡ...'
                        }
                        className="w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 pl-9 pr-10 text-sm font-mono-tabular text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showPassword ? 'ደብቅ' : 'አሳይ'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-[var(--radius-control)] bg-brand-primary py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? 'በማረጋገጥ ላይ...' : 'ግባ'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
