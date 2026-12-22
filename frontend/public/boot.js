(function () {
  function saved(key, allowed) {
    try {
      var value = localStorage.getItem(key);
      return allowed.indexOf(value) >= 0 ? value : null;
    } catch (e) {
      return null;
    }
  }
  var root = document.documentElement;
  root.dataset.theme =
    saved('mona.theme', ['dark', 'light']) ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.lang =
    saved('mona.lang', ['ja', 'en']) || (/^ja\b/i.test(navigator.language || '') ? 'ja' : 'en');
})();
