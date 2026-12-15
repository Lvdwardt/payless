const ARCHIVE_SITEKEY_RE = /['"]sitekey['"]\s*:\s*['"]([\w-]{20,})['"]/;

export const DEFAULT_ARCHIVE_SITEKEY = "6LeQbtsSAAAAAHevV56qhVr_0JhQI7N-zTPoOoWJ";

/** The live key from archive's challenge page, so a key swap on their side doesn't break solving. */
export function extractRecaptchaSitekey(html: string): string | null {
  return html.match(ARCHIVE_SITEKEY_RE)?.[1] ?? null;
}

function scriptValue(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function nativeSolvePage(options: {
  sid: string;
  target: string;
  website: string;
  sitekey: string | null;
  vncUrl: string;
}): string {
  const { sid, target, website, sitekey, vncUrl } = options;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payless — unlocking article</title>
  <script defer src="https://addless-share-worker.lvdw.workers.dev/script.js"
    data-website-id="68fd502a-c9e4-4a63-a9a8-5ad1c14a0ac9"
    data-host="https://addless-share-worker.lvdw.workers.dev"
    data-auto-track="false"></script>
  <style>
    :root { color-scheme: light; }
    body { font-family: Georgia, serif; background: #f4f2ec; color: #2a2438; margin: 0; min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 0 16px; box-sizing: border-box; }
    h1 { font-size: 1.25rem; margin: 2rem 0 0.25rem; text-align: center; }
    .hint { margin: 0.5rem auto 1.25rem; color: #5b5368; font-size: 0.9rem; max-width: 22rem; text-align: center; line-height: 1.4; }
    #widget { min-height: 78px; display: flex; justify-content: center; }
    .status { margin: 1.25rem 0; text-align: center; font-size: 0.9rem; color: #5b5368; min-height: 1.4em; }
    .ok { color: #0f7a45; } .err { color: #a12626; }
    .back { display: inline-block; padding: 0.7rem 1.2rem; border-radius: 8px; background: #2a2438; color: #fff; text-decoration: none; font-size: 0.95rem; }
    .hidden { display: none !important; }
    .fallback { margin-top: auto; padding: 1.5rem 0; font-size: 0.8rem; }
    .fallback a { color: #5b5368; }
  </style>
</head>
<body>
  <h1>Unlocking your article</h1>
  <p class="hint">archive.today wants a quick check. Tick the box and pick the images; Payless takes it from there.</p>
  <div id="widget"></div>
  <p class="status" id="status">Loading the check…</p>
  <a class="back hidden" id="back" href="#">Back to Payless</a>
  <p class="fallback"><a href="${vncUrl.replace(/"/g, "&quot;")}" id="vnc">Not working? Use the remote browser instead</a></p>

  <script>
    var sid = ${scriptValue(sid)};
    var target = ${scriptValue(target)};
    var website = ${scriptValue(website)};
    var sitekey = ${scriptValue(sitekey)};
    var startedAt = Date.now();
    var statusEl = document.getElementById('status');
    var backEl = document.getElementById('back');
    var widgetId = null;

    function track(name, data) {
      var payload = Object.assign({ website: website, mode: 'native' }, data || {});
      var tries = 0;
      (function send() {
        if (window.umami) { try { window.umami.track(name, payload); } catch (e) {} return; }
        if (tries++ < 40) setTimeout(send, 250);
      })();
    }

    function setStatus(text, cls) {
      statusEl.textContent = text;
      statusEl.className = 'status' + (cls ? ' ' + cls : '');
    }

    function finish() {
      setStatus('Unlocked. Your article is loading in Payless.', 'ok');
      document.getElementById('widget').classList.add('hidden');
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: 'payless-captcha-done', sid: sid }, '*');
        }
      } catch (e) {}
      backEl.classList.remove('hidden');
      backEl.addEventListener('click', function (e) {
        e.preventDefault();
        try { window.close(); } catch (err) {}
        if (document.referrer) history.back();
      });
      setTimeout(function () { try { window.close(); } catch (e) {} }, 1200);
    }

    // archive's own challenge page sends a ThumbmarkJS fingerprint with the
    // answer and ignores answers without one. Same script, same fallbacks.
    var FP_URL = 'https://cdn.jsdelivr.net/npm/@thumbmarkjs/thumbmarkjs@1.13.0/dist/thumbmark.umd.js';
    var fpPromise = null;
    function fingerprint() {
      if (fpPromise) return fpPromise;
      fpPromise = new Promise(function (resolve) {
        var done = false;
        function finish(fp) { if (!done) { done = true; clearTimeout(timer); resolve(fp); } }
        function fail(stage, err) {
          return { error: true, stage: stage, message: err && err.message ? err.message : String(err || ''), online: navigator.onLine };
        }
        var timer = setTimeout(function () { finish(fail('timeout', 'script/fingerprint timeout')); }, 10000);
        var script = document.createElement('script');
        script.crossOrigin = 'anonymous';
        script.src = FP_URL;
        script.onload = function () {
          try {
            if (!window.ThumbmarkJS || !ThumbmarkJS.Thumbmark) throw new Error('ThumbmarkJS not initialized');
            new ThumbmarkJS.Thumbmark().get().then(
              function (result) { finish(result.components); },
              function (err) { finish(fail('get', err)); }
            );
          } catch (err) { finish(fail('init', err)); }
        };
        script.onerror = function () { finish(fail('resource', 'script load failed')); };
        document.head.appendChild(script);
      });
      return fpPromise;
    }

    async function submit(token) {
      setStatus('Checking with archive.today…');
      track('captcha native submit');
      try {
        var fp = await fingerprint();
        var res = await fetch('/solve-token?sid=' + encodeURIComponent(sid), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: target, token: token, fp: fp }),
        });
        var data = await res.json();
        if (data.ok) {
          track('captcha solve done', { ms: Date.now() - startedAt });
          finish();
          return;
        }
        track('captcha solve error', { error: String(data.error || 'rejected').slice(0, 120) });
        setStatus((data.error || 'archive.today did not accept that.') + ' Try once more.', 'err');
      } catch (e) {
        setStatus('Network hiccup. Try once more.', 'err');
      }
      if (widgetId !== null) grecaptcha.reset(widgetId);
    }

    window.onRecaptchaLoad = function () {
      if (!sitekey) return;
      widgetId = grecaptcha.render('widget', {
        sitekey: sitekey,
        callback: submit,
        'expired-callback': function () { setStatus('The check expired. Tick the box again.'); },
        'error-callback': function () { setStatus('The check could not load. Use the remote browser below.', 'err'); },
      });
      setStatus('');
    };

    track('captcha solve open');
    if (sitekey) fingerprint();
    if (!sitekey) {
      finish();
    }
  </script>
  ${sitekey ? '<script src="https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit" async defer></script>' : ""}
</body>
</html>`;
}
