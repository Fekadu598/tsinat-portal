import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher';
import type {
  CoordinatorSectorId,
  FamilyId,
  HibretAccount,
  LoginTargetKey,
  LoginTargetType,
} from '../../types';
import {
  LOGIN_GROUPS,
  LOGIN_TEXT,
  type AccessCategory,
  type LoginGroupId,
  type TargetOption,
} from './loginPanel.config';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess?: (account: HibretAccount) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
}) => {
  const { loginDirectory, hasChairpersonPassword, bootstrapChairperson, loginWithAccount } = useApp();
  const { t } = useI18n();

  const [openGroup, setOpenGroup] = useState<LoginGroupId | null>('hibret');
  const [category, setCategory] = useState<AccessCategory>('CHAIRPERSON');
  const [selectedSectorId, setSelectedSectorId] = useState<CoordinatorSectorId>('politics');
  const [selectedFamilyId, setSelectedFamilyId] = useState<FamilyId>(1);
  const [selectedLabelKey, setSelectedLabelKey] = useState(LOGIN_GROUPS[0].options[0].labelKey);
  const [selectedPasscodeLabelKey, setSelectedPasscodeLabelKey] = useState(
    LOGIN_GROUPS[0].options[0].passcodeLabelKey
  );
  const [selectedKey, setSelectedKey] = useState('chair');
  const [selectedTargetType, setSelectedTargetType] = useState<LoginTargetType>(
    LOGIN_GROUPS[0].options[0].targetType
  );
  const [selectedTargetKey, setSelectedTargetKey] = useState<LoginTargetKey>(
    LOGIN_GROUPS[0].options[0].targetKey
  );

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setPassword('');
    setSetupPassword('');
    setSetupConfirm('');
    setOpenGroup('hibret');
  }, [isOpen]);

  const selectedAccount = useMemo(
    () =>
      loginDirectory.find((acc) => {
        if (category === 'CHAIRPERSON') return acc.role === 'CHAIRPERSON';
        if (category === 'VICE_CHAIRPERSON') return acc.role === 'VICE_CHAIRPERSON';
        if (category === 'COORDINATOR') return acc.role === 'COORDINATOR' && acc.sectorId === selectedSectorId;
        if (category === 'FAMILY_CHAIR') return acc.role === 'FAMILY_CHAIR' && acc.familyId === selectedFamilyId;
        return false;
      }),
    [loginDirectory, category, selectedSectorId, selectedFamilyId]
  );

  const selectedLabel = t(selectedLabelKey);
  const passcodeLabel = t(selectedPasscodeLabelKey);

  const applyOption = (option: TargetOption) => {
    setCategory(option.category);
    if (option.category === 'COORDINATOR') setSelectedSectorId(option.sectorId);
    if (option.category === 'FAMILY_CHAIR') setSelectedFamilyId(option.familyId);
    setSelectedLabelKey(option.labelKey);
    setSelectedPasscodeLabelKey(option.passcodeLabelKey);
    setSelectedKey(option.key);
    setSelectedTargetType(option.targetType);
    setSelectedTargetKey(option.targetKey);
    setError('');
    setPassword('');
  };

  const handleGroupHeader = (group: LoginGroupId) => {
    setOpenGroup((current) => (current === group ? null : group));
    setError('');
  };

  const onSelect = (option: TargetOption) => {
    applyOption(option);
    setOpenGroup(null);
  };

  const handleBootstrapChair = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword.length < 6) {
      setError(LOGIN_TEXT.errorPasswordLength);
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError(LOGIN_TEXT.errorPasswordMismatch);
      return;
    }
    setSubmitting(true);
    const res = await bootstrapChairperson(setupPassword);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || LOGIN_TEXT.errorPasswordLength);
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
    if (!selectedTargetKey) {
      setError(LOGIN_TEXT.errorSelectTarget);
      return;
    }
    if (!password.trim()) {
      setError(LOGIN_TEXT.errorEnterPasscode);
      return;
    }
    setSubmitting(true);
    const res = await loginWithAccount({
      accountId: selectedAccount?.id,
      password,
      targetType: selectedTargetType,
      targetKey: selectedTargetKey,
      expectedRole: category,
      expectedSectorId: category === 'COORDINATOR' ? selectedSectorId : undefined,
      expectedFamilyId: category === 'FAMILY_CHAIR' ? selectedFamilyId : undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || LOGIN_TEXT.errorEnterPasscode);
      return;
    }
    setPassword('');
    if (res.account) onAuthSuccess?.(res.account);
    onClose();
  };

  if (!isOpen) return null;

  const optionBtn = (active: boolean) =>
    `min-h-[44px] w-full rounded-[var(--radius-control)] border px-3 py-2.5 text-[13px] font-semibold text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
      active
        ? 'border-brand-primary bg-brand-primary text-white shadow-sm'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:border-brand-primary/40 hover:bg-brand-primary-soft/40 dark:hover:bg-slate-800'
    }`;

  return (
    <div
      className="phone-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(LOGIN_TEXT.login)}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark text-ink-light dark:text-ink-dark shadow-2xl"
        style={{ lineHeight: 1.65 }}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />

        <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-512x512.png?v=20270101_2"
                alt={t(LOGIN_TEXT.brand)}
                className="h-10 w-10 rounded-full object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                loading="eager"
                decoding="async"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light">
                  {t(LOGIN_TEXT.brand)}
                </p>
                <h2
                  className="font-display text-lg font-bold leading-tight text-ink-light dark:text-ink-dark"
                  style={{ lineHeight: 1.35 }}
                >
                  {!hasChairpersonPassword
                    ? t(LOGIN_TEXT.initialSetupTitle)
                    : t(LOGIN_TEXT.login)}
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                  {t(LOGIN_TEXT.office)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={t(LOGIN_TEXT.close)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3">
            <LanguageSwitcher />
          </div>
        </div>

        <div className="min-h-0 flex-1 p-5 sm:p-6 max-h-[78vh] overflow-y-auto">
          {!hasChairpersonPassword ? (
            <form onSubmit={handleBootstrapChair} className="space-y-4">
              <div className="rounded-[var(--radius-control)] border border-brand-primary/20 bg-brand-primary-soft/60 dark:bg-brand-primary/10 px-3.5 py-3 text-sm font-medium text-brand-primary dark:text-brand-primary-light">
                {t(LOGIN_TEXT.initialSetupIntro)}
              </div>
              {error && <InlineError message={error} />}
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-ink-light dark:text-ink-dark">
                  {t(LOGIN_TEXT.newPassword)}
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 pl-9 pr-11 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    placeholder={t(LOGIN_TEXT.enterPasscode)}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetupPassword((v) => !v)}
                    className="tap-target absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showSetupPassword ? t(LOGIN_TEXT.hide) : t(LOGIN_TEXT.show)}
                  >
                    {showSetupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-ink-light dark:text-ink-dark">
                  {t(LOGIN_TEXT.confirmPasscode)}
                </span>
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                  placeholder={t(LOGIN_TEXT.confirmPasscode)}
                  autoComplete="new-password"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? t(LOGIN_TEXT.setupSubmitting) : t(LOGIN_TEXT.setupSubmit)}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-ink-light dark:text-ink-dark">
                  {t(LOGIN_TEXT.selectTarget)}
                </p>
                {LOGIN_GROUPS.map((group) => {
                  const open = openGroup === group.id;
                  return (
                    <div
                      key={group.id}
                      className="rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => handleGroupHeader(group.id)}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        aria-expanded={open}
                        aria-controls={`login-group-${group.id}`}
                      >
                        <span className="text-sm font-bold text-ink-light dark:text-ink-dark">
                          {t(group.labelKey)}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {open && (
                        <div
                          id={`login-group-${group.id}`}
                          className="border-t border-slate-200 dark:border-slate-700 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2"
                        >
                          {group.options.map((option) => (
                            <button
                              key={option.key}
                              type="button"
                              onClick={() => onSelect(option)}
                              className={optionBtn(selectedKey === option.key)}
                              aria-pressed={selectedKey === option.key}
                            >
                              {t(option.labelKey)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="rounded-[var(--radius-control)] border border-brand-primary/15 bg-brand-primary-soft/40 dark:bg-brand-primary/10 px-3.5 py-3">
                <p className="text-[11px] font-semibold text-ink-muted-light dark:text-ink-muted-dark">
                  {t(LOGIN_TEXT.selected)}
                </p>
                <p
                  className="mt-0.5 text-sm font-bold text-brand-primary dark:text-brand-primary-light"
                  style={{ lineHeight: 1.5 }}
                >
                  {selectedLabel}
                </p>
              </div>

              {error && <InlineError message={error} />}

              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-ink-light dark:text-ink-dark">
                  {passcodeLabel}
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={t(LOGIN_TEXT.enterPasscode)}
                    autoComplete="current-password"
                    className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 pl-9 pr-12 text-sm text-ink-light dark:text-ink-dark focus:border-brand-primary focus:outline-none"
                    aria-label={passcodeLabel}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="tap-target absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showPassword ? t(LOGIN_TEXT.hide) : t(LOGIN_TEXT.show)}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? t(LOGIN_TEXT.signingIn) : t(LOGIN_TEXT.signIn)}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

function InlineError({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      aria-live="polite"
      className="flex items-start gap-2 rounded-[var(--radius-control)] border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-sm text-red-700 dark:text-red-300"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span style={{ lineHeight: 1.6 }}>{t(message)}</span>
    </div>
  );
}
