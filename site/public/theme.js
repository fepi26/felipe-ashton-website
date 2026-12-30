// Before the first paint, so the page never flashes the other theme.
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light') document.documentElement.dataset.theme = theme;
} catch {
  // Storage is blocked: stay with the default.
}
// Coming from the menu, the page fades in; see shell.js.
try {
  if (sessionStorage.getItem('arriving')) {
    sessionStorage.removeItem('arriving');
    document.documentElement.classList.add('arriving');
  }
} catch {
  // Storage is blocked: the page simply appears.
}
