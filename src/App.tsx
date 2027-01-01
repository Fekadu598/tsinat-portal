import { useI18n } from './i18n/I18nContext';
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { MainLayout } from './components/layout/MainLayout';
import { AppProvider, useApp } from './context/AppContext';
import { HomePage, type AppSection } from './pages/HomePage';
import type { HibretAccount } from './types';

const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const AccountProfile = lazy(() =>
  import('./pages/AccountProfile').then((m) => ({ default: m.AccountProfile }))
);
const ExperiencePage = lazy(() =>
  import('./pages/ExperiencePage').then((m) => ({ default: m.ExperiencePage }))
);
const FamiliesPage = lazy(() =>
  import('./pages/FamiliesPage').then((m) => ({ default: m.FamiliesPage }))
);
const MainHibretPage = lazy(() =>
  import('./pages/MainHibretPage').then((m) => ({ default: m.MainHibretPage }))
);
const SectorsPage = lazy(() =>
  import('./pages/SectorsPage').then((m) => ({ default: m.SectorsPage }))
);

const PageLoadingFallback: React.FC = () => {
  const { t: translateUi } = useI18n();
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-[var(--radius-card)] border border-slate-200 dark:border-slate-800 bg-surface-card-light dark:bg-surface-card-dark p-10 text-center">
      <img
        src="/pwa-512x512.png?v=20270101_2"
        alt=""
        aria-hidden="true"
        className="h-16 w-16 rounded-full object-cover bg-white p-1 border border-slate-200 dark:border-slate-700 shadow-sm"
        loading="eager"
        decoding="async"
      />
      <p className="mt-4 text-xs font-medium text-ink-muted-light dark:text-ink-muted-dark">
        {translateUi("ገጹ በመጫን ላይ ነው...")}
      </p>
    </div>
  );
};

const PortalShell: React.FC = () => {
  const { currentAccount, isSupervisor } = useApp();
  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [historyStack, setHistoryStack] = useState<AppSection[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const activeSectionRef = useRef<AppSection>('home');

  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  useEffect(() => {
    window.history.replaceState({ section: 'home' }, '');
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as { section?: AppSection } | null;
      const target = state?.section ?? 'home';
      setActiveSection(target);
      setHistoryStack((prev) => prev.slice(0, -1));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((nextSection: AppSection) => {
    if (nextSection === activeSectionRef.current) return;
    setHistoryStack((prev) => [...prev, activeSectionRef.current]);
    setActiveSection(nextSection);
    window.history.pushState({ section: nextSection }, '');
  }, []);

  const handleGoBack = useCallback(() => {
    if (historyStack.length > 0) {
      window.history.back();
      return;
    }
    if (activeSectionRef.current !== 'home') {
      setActiveSection('home');
      window.history.replaceState({ section: 'home' }, '');
    }
  }, [historyStack.length]);

  useEffect(() => {
    const blockedPublic = !currentAccount && activeSection !== 'home';
    const blockedVault = !isSupervisor && activeSection === 'main_hibret';
    const blockedSectors =
      currentAccount &&
      !isSupervisor &&
      currentAccount.role !== 'COORDINATOR' &&
      currentAccount.role !== 'NEWS_COMMITTEE_MEMBER' &&
      activeSection === 'sectors';
    const blockedFamilies =
      currentAccount &&
      !isSupervisor &&
      currentAccount.role !== 'FAMILY_CHAIR' &&
      currentAccount.role !== 'MEMBER' &&
      activeSection === 'families';

    if (blockedPublic || blockedVault || blockedSectors || blockedFamilies) {
      setActiveSection('home');
      setHistoryStack([]);
      window.history.replaceState({ section: 'home' }, '');
    }
  }, [currentAccount, isSupervisor, activeSection]);

  const handleAuthSuccess = (account: HibretAccount) => {
    if (
      account.role === 'CHAIRPERSON' ||
      account.role === 'VICE_CHAIRPERSON'
    ) {
      // Warm the section chunk in the background so first navigation is instant.
      void import('./pages/MainHibretPage');
      navigateTo('main_hibret');
    } else if (
      account.role === 'COORDINATOR' ||
      account.role === 'NEWS_COMMITTEE_MEMBER'
    ) {
      void import('./pages/SectorsPage');
      navigateTo('sectors');
    } else {
      void import('./pages/FamiliesPage');
      navigateTo('families');
    }
  };

  return (
    <>
      <MainLayout
        activeSection={activeSection}
        canGoBack={activeSection !== 'home' || historyStack.length > 0}
        onGoBack={handleGoBack}
        onNavigate={navigateTo}
        onOpenAuth={() => setAuthModalOpen(true)}
      >
        {activeSection === 'home' && (
          <HomePage
            onNavigate={navigateTo}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {activeSection !== 'home' && (
          <Suspense fallback={<PageLoadingFallback />}>
            {activeSection === 'main_hibret' && (
              <MainHibretPage onOpenAuth={() => setAuthModalOpen(true)} />
            )}
            {activeSection === 'sectors' && (
              <SectorsPage onOpenAuth={() => setAuthModalOpen(true)} />
            )}
            {activeSection === 'families' && (
              <FamiliesPage onOpenAuth={() => setAuthModalOpen(true)} />
            )}
            {activeSection === 'experience' && (
              <ExperiencePage onOpenAuth={() => setAuthModalOpen(true)} />
            )}
            {activeSection === 'profile' && (
              <AccountProfile
                onNavigate={navigateTo}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}
          </Suspense>
        )}
      </MainLayout>

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            onAuthSuccess={handleAuthSuccess}
          />
        </Suspense>
      )}
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <PortalShell />
    </AppProvider>
  );
}
