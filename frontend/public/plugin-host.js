// Runs inside a sandboxed frame (see PLUGIN_HOST_CSP in the server). Each call gets a new worker,
// which has no network, storage or page, and is stopped when it answers or takes too long.
(function () {
  'use strict';
  var LIMIT_MS = 5000;

  function runtime() {
    var plugin;
    var words = {};
    self.crescode = {
      register: function (value) { plugin = value; },
      t: function (key) { return words[key] === undefined ? key : words[key]; },
    };
    self.onmessage = function (event) {
      var call = event.data;
      words = call.words;
      Promise.resolve()
        .then(function () {
          var run = call.name === undefined ? plugin[call.kind] : plugin[call.kind][call.name];
          return run(call.input, call.target);
        })
        .then(function (result) { self.postMessage({ result: result }); })
        .catch(function () { self.postMessage({ error: 'PLUGIN_FAILED' }); });
    };
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var request = event.data;
    var source = '(' + runtime + ')();\n' + request.code;
    var url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    var worker = new Worker(url);
    var timer = window.setTimeout(function () { finish({ error: 'PLUGIN_TIMEOUT' }); }, LIMIT_MS);

    function finish(answer) {
      window.clearTimeout(timer);
      worker.onmessage = worker.onerror = null;
      worker.terminate();
      URL.revokeObjectURL(url);
      window.parent.postMessage({ id: request.id, answer: answer }, '*');
    }
    worker.onmessage = function (message) { finish(message.data); };
    worker.onerror = function (error) {
      error.preventDefault();
      finish({ error: 'PLUGIN_FAILED' });
    };
    worker.postMessage(request.call);
  });
})();
