(() => {
  const root = document.documentElement;
  let mode = 'system';

  try {
    mode = localStorage.getItem('color-mode') || 'system';
  } catch {
    // Storage can be unavailable; fall back to the operating system.
  }

  const dark =
    mode === 'dark' ||
    (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.add(dark ? 'dark' : 'light');
})();
