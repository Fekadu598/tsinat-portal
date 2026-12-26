import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { I18nProvider } from './i18n/I18nContext';
import { clearStaleAppState } from './utils/clearStaleAppState.ts';
import './index.css';

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
});

// Clear stale service workers / caches / legacy Hidase ghost keys before render.
void clearStaleAppState().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <I18nProvider>
      <App />
    </I18nProvider>
  );
});
