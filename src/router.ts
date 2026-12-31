import { useLayoutEffect, useState } from 'preact/hooks';

const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

export function useRoute(): string[] {
  const [route, setRoute] = useState(parse);
  useLayoutEffect(() => {
    const l = () => setRoute(parse());
    addEventListener('hashchange', l);
    l(); // Wechsel zwischen erstem Rendern und Anmeldung nicht verpassen
    return () => removeEventListener('hashchange', l);
  }, []);
  return route;
}

export function go(path: string, replace = false) {
  const url = `#/${path}`;
  if (replace) {
    history.replaceState(null, '', url);
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = url;
}
