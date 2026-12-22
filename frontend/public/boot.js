(function () {
  function saved(key, allowed) {
    try {
      var value = localStorage.getItem(key);
      return allowed.indexOf(value) >= 0 ? value : null;
    } catch (e) {
      return null;
    }
  }
  // Settings saved while the app was still called mona.
  try {
    ['theme', 'lang', 'project'].forEach(function (key) {
      var old = localStorage.getItem('mona.' + key);
      if (old === null) return;
      if (localStorage.getItem('crescode.' + key) === null) {
        localStorage.setItem('crescode.' + key, old);
      }
      localStorage.removeItem('mona.' + key);
    });
  } catch (e) {
    // Storage can be blocked; the defaults below then apply.
  }
  var root = document.documentElement;
  root.dataset.theme =
    saved('crescode.theme', ['dark', 'light']) ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.lang =
    saved('crescode.lang', ['ja', 'en']) || (/^ja\b/i.test(navigator.language || '') ? 'ja' : 'en');
})();
