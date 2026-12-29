// Before the first paint, so the page never flashes the other theme.
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light') document.documentElement.dataset.theme = theme;
} catch {
  // Storage is blocked: stay with the default.
}
