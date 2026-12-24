import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {OfflineIndicator} from './components/OfflineIndicator.tsx';
import {I18nProvider} from './i18n/index.tsx';
import './index.css';

if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <I18nProvider>
      <App />
      <OfflineIndicator />
    </I18nProvider>
  </ErrorBoundary>
);
