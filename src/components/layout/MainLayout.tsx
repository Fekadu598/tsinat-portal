import { useI18n } from '../../i18n/I18nContext';
import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  FolderKanban,
  Home,
  Lock,
  LogIn,
  LogOut,
  Menu,
  MoreHorizontal,
  Moon,
  Newspaper,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getHibretRoleLabelAm } from '../../data/hibretUiMetadata';
import { usePersistentImageUrl } from '../../hooks/usePersistentImageUrl';
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher';
import type { AppSection } from '../../pages/HomePage';
import { FeedbackToast } from '../common/FeedbackToast';

interface MainLayoutProps {
  activeSection: AppSection;
  canGoBack?: boolean;
  onGoBack?: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenAuth: () => void;
  children: React.ReactNode;
}

const PUBLIC_NAV_ITEMS: Array<{
  id: AppSection;
  labelAm: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'home',
    labelAm: 'የጋራ ገጽ',
    icon: <Home className="h-4 w-4 shrink-0" />,
  },
];

/* Short labels keep the phone bottom navigation ergonomic at 320px while the
   sidebar and drawer retain the full institutional wording. */
const SHORT_NAV_LABELS: Partial<Record<AppSection, string>> = {
  home: 'የጋራ ገጽ',
  main_hibret: 'ማህደር',
  sectors: 'ዘርፎች',
  families: 'ቤተሰቦች',
  experience: 'ተሞክሮ',
  profile: 'መገለጫ',
};

export const MainLayout: React.FC<MainLayoutProps> = ({
  activeSection,
  canGoBack = false,
  onGoBack,
  onNavigate,
  onOpenAuth,
  children,
}) => {
  const { t: translateUi } = useI18n();
  const { currentAccount, isSupervisor, theme, toggleTheme, logout } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const avatarSrc = usePersistentImageUrl(currentAccount?.avatarUrl);

  const roleLabelAm = currentAccount
    ? getHibretRoleLabelAm(
        currentAccount.role,
        currentAccount.sectorId,
        currentAccount.committeeId,
        currentAccount.familyId
      )
    : '';

  const handleNavClick = (section: AppSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  const navItems = useMemo(() => {
    if (!currentAccount) return PUBLIC_NAV_ITEMS;

    if (isSupervisor) {
      return [
        {
          id: 'home' as AppSection,
          labelAm: 'የጋራ ገጽ',
          icon: <Home className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'main_hibret' as AppSection,
          labelAm: 'የሕብረት ሰብሳቢ ማህደር',
          icon: <Lock className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'sectors' as AppSection,
          labelAm: 'ዘርፎች እና ኮሚቴዎች',
          icon: <FolderKanban className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'families' as AppSection,
          labelAm: 'ቤተሰቦች',
          icon: <Users className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'experience' as AppSection,
          labelAm: 'የተሞክሮ ማዕከል',
          icon: <Camera className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'profile' as AppSection,
          labelAm: 'መገለጫ እና መለያዎች',
          icon: <UserIcon className="h-4 w-4 shrink-0" />,
        },
      ];
    }

    if (currentAccount.role === 'COORDINATOR') {
      return [
        {
          id: 'home' as AppSection,
          labelAm: 'የጋራ ገጽ',
          icon: <Home className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'sectors' as AppSection,
          labelAm: 'የዘርፌ ገጽ',
          icon: <FolderKanban className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'experience' as AppSection,
          labelAm: 'የተሞክሮ ማዕከል',
          icon: <Camera className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'profile' as AppSection,
          labelAm: 'የግል መገለጫ',
          icon: <UserIcon className="h-4 w-4 shrink-0" />,
        },
      ];
    }

    if (currentAccount.role === 'NEWS_COMMITTEE_MEMBER') {
      return [
        {
          id: 'home' as AppSection,
          labelAm: 'የጋራ ገጽ',
          icon: <Home className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'sectors' as AppSection,
          labelAm: 'የዜና ኮሚቴዬ ገጽ',
          icon: <Newspaper className="h-4 w-4 shrink-0" />,
        },
        {
          id: 'profile' as AppSection,
          labelAm: 'የግል መገለጫ',
          icon: <UserIcon className="h-4 w-4 shrink-0" />,
        },
      ];
    }

    return [
      {
        id: 'home' as AppSection,
        labelAm: 'የጋራ ገጽ',
        icon: <Home className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'families' as AppSection,
        labelAm: 'የቤተሰቤ ገጽ',
        icon: <Users className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'experience' as AppSection,
        labelAm: 'የተሞክሮ ማዕከል',
        icon: <Camera className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'profile' as AppSection,
        labelAm: 'የግል መገለጫ',
        icon: <UserIcon className="h-4 w-4 shrink-0" />,
      },
    ];
  }, [currentAccount, isSupervisor]);

  const currentNav = navItems.find((i) => i.id === activeSection);
  const showMoreInBottomBar = navItems.length > 5;
  const bottomNavItems = navItems.slice(0, showMoreInBottomBar ? 4 : 5);

  const SidebarBody = (
    <div className="flex h-full flex-col justify-between bg-surface-card-light dark:bg-surface-card-dark border-r border-slate-200 dark:border-slate-800">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="h-1 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose" />
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 pb-5 pl-5 pr-12 pt-[max(1.25rem,calc(var(--safe-top)+1rem))] lg:pr-5">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex w-full items-center gap-3 text-left cursor-pointer group"
          >
            <img
              src="/pwa-512x512.png?v=20270101_2"
              alt={translateUi("የጽናት ሕብረት")}
              className="h-11 w-11 shrink-0 rounded-full object-cover bg-white border border-slate-200 dark:border-slate-700"
              loading="eager"
              decoding="async"
            />
            <div className="min-w-0">
              <p className="line-clamp-2 font-display text-[13px] font-bold leading-snug text-ink-light dark:text-ink-dark group-hover:text-brand-primary dark:group-hover:text-brand-primary-light transition-colors">
                {translateUi("የጽናት ሕብረት ዲጂታል ማዕከል")}
              </p>
              <p className="mt-1 truncate text-[11px] text-ink-muted-light dark:text-ink-muted-dark">
                {translateUi("አቃቂ ቃሊቲ · ወረዳ 12")}
              </p>
            </div>
          </button>
        </div>

        <nav className="p-3 space-y-1.5" aria-label={translateUi("ዋና የዳሰሳ ምናሌ")}>
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`tap-target flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3.5 py-3 text-[13px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-brand-primary text-white shadow-[var(--shadow-soft)]"
                    : "text-ink-muted-light dark:text-ink-muted-dark hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-ink-light dark:hover:text-ink-dark"
                }`}
              >
                {item.icon}
                <span className="truncate">{translateUi(item.labelAm)}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-3 border-t border-slate-200 dark:border-slate-800 px-4 pt-4 pb-[max(1rem,calc(var(--safe-bottom)+0.75rem))]">
        <div className="lg:hidden">
          <LanguageSwitcher className="justify-start" />
        </div>

        {currentAccount ? (
          <>
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              aria-current={activeSection === 'profile' ? 'page' : undefined}
              className={`w-full text-left rounded-[var(--radius-control)] border p-3.5 transition-colors cursor-pointer group ${
                activeSection === 'profile'
                  ? "border-brand-primary bg-brand-primary-soft dark:bg-brand-primary/20"
                  : "border-slate-200 dark:border-slate-800 bg-surface-light dark:bg-surface-dark hover:border-brand-primary/40"
              }`}
            >
              <div className="flex items-center gap-3">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={currentAccount.fullNameAm}
                    className="h-10 w-10 shrink-0 rounded-full object-cover border border-brand-primary/30"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary text-xs font-bold text-white">
                    {currentAccount.fullNameAm.trim().slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-xs font-bold text-ink-light dark:text-ink-dark">
                    {currentAccount.fullNameAm}
                  </p>
                  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-primary-soft dark:bg-brand-primary/20 px-2 py-0.5 text-[10px] font-semibold text-brand-primary dark:text-brand-primary-light">
                    <ShieldCheck className="h-3 w-3 shrink-0" />
                    <span className="truncate">{translateUi(roleLabelAm)}</span>
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-primary transition-colors" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void logout();
              }}
              className="tap-target flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-slate-200 dark:border-slate-700 bg-surface-card-light dark:bg-surface-card-dark px-3 py-2.5 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{translateUi("ውጣ")}</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAuth();
            }}
            className="tap-target flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-primary px-3 py-3 text-xs font-semibold text-white shadow-[var(--shadow-soft)] hover:bg-brand-primary-hover transition-colors cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{translateUi("ግባ")}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-light dark:bg-surface-dark text-ink-light dark:text-ink-dark flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-72 no-print">
        {SidebarBody}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden no-print"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-80 max-w-[88vw] bg-surface-card-light dark:bg-surface-card-dark shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="tap-target absolute right-3 inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              style={{ top: 'calc(0.75rem + var(--safe-top))' }}
              aria-label={translateUi("ዝጋ")}
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarBody}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-72">
        <header
          className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-surface-card-light/95 dark:bg-surface-card-dark/95 backdrop-blur-xs px-3 py-2 sm:h-16 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-0 lg:px-8 no-print"
          style={{ paddingTop: 'max(0.5rem, calc(var(--safe-top) + 0.5rem))' }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="tap-target inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
              aria-label={translateUi("ሜኑ ክፈት")}
            >
              <Menu className="h-5 w-5" />
            </button>
            {canGoBack && onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="tap-target inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label={translateUi("ወደ ኋላ ተመለስ")}
              >
                <ArrowLeft className="h-3.5 w-3.5 text-brand-primary dark:text-brand-primary-light" />
                <span className="hidden sm:inline">{translateUi("ተመለስ")}</span>
              </button>
            )}
            <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2.5">
              <span className="line-clamp-2 text-balance font-display text-sm font-bold leading-snug text-ink-light dark:text-ink-dark sm:text-base lg:text-base">
                {currentNav ? translateUi(currentNav.labelAm) : translateUi('የጋራ ገጽ')}
              </span>
              {currentAccount && (
                <span className="hidden max-w-[220px] sm:inline-flex items-center gap-1.5 rounded-full border border-brand-primary/20 bg-brand-primary-soft dark:bg-brand-primary/15 dark:border-brand-primary/30 px-2.5 py-1 text-[11px] font-semibold text-brand-primary dark:text-brand-primary-light">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span className="truncate">{translateUi(roleLabelAm)}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden md:block">
              <LanguageSwitcher compact />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="tap-target inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={theme === 'dark' ? translateUi("ብርሃናማ ገጽታ") : translateUi("ጨለማ ገጽታ")}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {currentAccount ? (
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                aria-current={activeSection === 'profile' ? 'page' : undefined}
                className={`tap-target inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeSection === 'profile'
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-ink-light dark:text-ink-dark hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title={translateUi("የግል መገለጫ")}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={currentAccount.fullNameAm}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                      activeSection === 'profile'
                        ? "bg-white/20 text-white"
                        : "bg-brand-primary text-white"
                    }`}
                  >
                    {currentAccount.fullNameAm.trim().slice(0, 2)}
                  </span>
                )}
                <span className="hidden md:inline max-w-[130px] truncate">
                  {currentAccount.fullNameAm}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="tap-target inline-flex items-center gap-1.5 rounded-lg bg-brand-primary px-4 py-2.5 text-xs font-semibold text-white shadow-[var(--shadow-soft)] hover:bg-brand-primary-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{translateUi("ግባ")}</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3 py-4 pb-16 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
          {children}
        </main>
      </div>

      {/* Phone-first bottom navigation: keeps primary destinations in thumb reach
          on small phones and tablets while the desktop sidebar stays unchanged. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-surface-card-light/95 dark:bg-surface-card-dark/95 backdrop-blur-xs shadow-[0_-6px_24px_-18px_rgb(15_23_42_/_0.4)] lg:hidden no-print"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        aria-label={translateUi("ዋና የዳሰሳ ምናሌ")}
      >
        <div className="h-0.5 w-full bg-gradient-to-r from-brand-gold via-brand-primary to-brand-rose opacity-80" />
        <div className="mx-auto flex w-full max-w-2xl items-stretch justify-around">
          {bottomNavItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`tap-target relative flex min-h-[60px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1.5 py-2 text-center text-[10px] font-semibold leading-tight transition-colors cursor-pointer ${
                  active
                    ? 'text-brand-primary dark:text-brand-primary-light'
                    : 'text-ink-muted-light dark:text-ink-muted-dark'
                }`}
              >
                {active && (
                  <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand-primary dark:bg-brand-primary-light" />
                )}
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full ${
                    active ? 'bg-brand-primary-soft dark:bg-brand-primary/20' : ''
                  }`}
                >
                  {item.icon}
                </span>
                <span className="line-clamp-1 w-full break-words">
                  {translateUi(SHORT_NAV_LABELS[item.id] ?? item.labelAm)}
                </span>
              </button>
            );
          })}
          {showMoreInBottomBar && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="tap-target relative flex min-h-[60px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1.5 py-2 text-center text-[10px] font-semibold leading-tight text-ink-muted-light dark:text-ink-muted-dark transition-colors cursor-pointer"
              aria-label={translateUi("ሜኑ ክፈት")}
            >
              <span className="flex h-7 w-11 items-center justify-center rounded-full">
                <MoreHorizontal className="h-4 w-4 shrink-0" />
              </span>
              <span className="line-clamp-1 w-full">{translateUi("ተጨማሪ")}</span>
            </button>
          )}
        </div>
      </nav>

      <FeedbackToast />
    </div>
  );
};
