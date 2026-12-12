import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const UPDATE_RELOAD_GUARD_KEY = 'krono_sw_last_reload_ts';
const UPDATE_CHECK_INTERVAL_MS = 60_000;
const UPDATE_CHECK_MIN_GAP_MS = 15_000;

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // Only reload when replacing an existing controller (avoid reloading on first-ever visit)
  let hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  let lastCheckTs = 0;

  const triggerSafeReload = () => {
    if (reloading) return;
    try {
      const prev = Number(sessionStorage.getItem(UPDATE_RELOAD_GUARD_KEY) || '0');
      if (Date.now() - prev < 10_000) return;
      sessionStorage.setItem(UPDATE_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // Ignore sessionStorage restrictions
    }
    reloading = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      triggerSafeReload();
    } else {
      hadController = true;
    }
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Force immediate activation and page refresh whenever a newer build is waiting
      hadController = true;
      void updateSW(true);
    },
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      const checkForUpdates = async (force = false) => {
        if (!navigator.onLine || registration.installing) return;
        const now = Date.now();
        if (!force && now - lastCheckTs < UPDATE_CHECK_MIN_GAP_MS) return;
        lastCheckTs = now;

        try {
          // Bypass GitHub Pages / browser HTTP cache on sw.js so updates are detected immediately
          const res = await fetch(swUrl, {
            cache: 'no-store',
            headers: {
              cache: 'no-store',
              'cache-control': 'no-cache',
            },
          });
          if (res.status === 200) {
            await registration.update();
          }
          if (registration.waiting) {
            hadController = true;
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        } catch {
          // Ignore network errors while offline
        }
      };

      // Check shortly after startup, periodically, and whenever returning to the app
      window.setTimeout(() => void checkForUpdates(true), 1500);
      window.setInterval(() => void checkForUpdates(false), UPDATE_CHECK_INTERVAL_MS);

      window.addEventListener('online', () => void checkForUpdates(true));
      window.addEventListener('focus', () => void checkForUpdates(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void checkForUpdates(false);
        }
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
