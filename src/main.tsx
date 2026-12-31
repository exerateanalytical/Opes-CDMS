import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppSplashScreen} from './components/AppSplashScreen.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {LanguageProvider} from './contexts/LanguageContext.tsx';
import './index.css';

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        const scriptUrl =
          reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
        if (scriptUrl.includes('dev-sw.js')) {
          void reg.unregister();
        }
      }
    })
    .catch(() => {
      // ignore service worker inspection failures in restricted iframes
    });
}

try {
  const savedTextScale = window.localStorage.getItem('opes_cdms_text_scale_v1');
  if (savedTextScale === 'standard' || savedTextScale === 'large' || savedTextScale === 'xlarge') {
    document.documentElement.dataset.textScale = savedTextScale;
  } else {
    document.documentElement.dataset.textScale = 'standard';
  }
} catch {
  document.documentElement.dataset.textScale = 'standard';
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <LanguageProvider>
      <AppSplashScreen />
      <App />
    </LanguageProvider>
  </ErrorBoundary>,
);
