/** Separate build targets; the development query is never a production switch. */
export const XHS_BUILD = import.meta.env.VITE_EDITION === 'xhs';
export function customGenerationEnabled() {
  if (XHS_BUILD || (typeof window !== 'undefined' && window.xhs)) return false;
  return !(import.meta.env.DEV && new URLSearchParams(location.search).get('edition') === 'xhs');
}
