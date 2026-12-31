import { useLayoutEffect, useState } from 'preact/hooks';
import { toast } from './data/store';

interface PromptEvent extends Event { prompt(): Promise<void> }
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as PromptEvent;
  emit();
});
addEventListener('appinstalled', () => { deferred = null; emit(); });

export const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const canPrompt = () => !!deferred;
export const promptInstall = () => { deferred?.prompt(); deferred = null; emit(); };

export function useInstall() {
  const [, tick] = useState(0);
  useLayoutEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
}

/** Registriert den Service Worker; neue Versionen werden erst nach Zustimmung aktiv, nie mitten im Spiel. */
export async function registerWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  let refresh = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => refresh && location.reload());
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const offer = (w: ServiceWorker | null) => {
      if (w && navigator.serviceWorker.controller)
        toast('Neue Version verfügbar', { label: 'Laden', run: () => { refresh = true; w.postMessage('activate'); } });
    };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => w.state === 'installed' && offer(w));
    });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
  } catch { /* App läuft auch ohne Offline-Speicher */ }
}
