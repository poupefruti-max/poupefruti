/* Ponte de sessão para páginas abertas via file://, onde cada HTML pode ter localStorage isolado.
   Em http(s) o localStorage já é compartilhado e este script não altera nada. */
(function () {
  'use strict';
  const TOKEN_KEY = 'poupefruti_token';
  const BRIDGED_KEY = 'poupefruti_token_bridged';
  const HASH_MARKER = '#pf_token=';
  const LOGOUT_MARKER = '#pf_logout=1';
  const COOKIE_MAX_AGE = 7 * 24 * 60 * 60;
  const MARKER_RE = /#pf_token=[^#]*|#pf_logout=1(?=#|$)/g;

  if (window.location.protocol !== 'file:') {
    window.PFSession = { withToken: url => url };
    return;
  }

  function getCookieToken() {
    try {
      const match = document.cookie.match(/(?:^|;\s*)poupefruti_token=([^;]*)/);
      return match ? decodeURIComponent(match[1]) : '';
    } catch {
      return '';
    }
  }

  function setCookieToken(token) {
    try {
      document.cookie = `${TOKEN_KEY}=${encodeURIComponent(token)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`;
    } catch {}
  }

  function clearCookieToken() {
    try {
      document.cookie = `${TOKEN_KEY}=; path=/; max-age=0; SameSite=Lax`;
    } catch {}
  }

  function detectCookieBridge() {
    try {
      document.cookie = 'pf_cookie_probe=1; path=/; SameSite=Lax';
      const works = document.cookie.indexOf('pf_cookie_probe=1') !== -1;
      document.cookie = 'pf_cookie_probe=; path=/; max-age=0; SameSite=Lax';
      return works;
    } catch {
      return false;
    }
  }

  const useCookieBridge = detectCookieBridge();
  const nativeSetItem = Storage.prototype.setItem;
  const nativeRemoveItem = Storage.prototype.removeItem;
  const nativeClear = Storage.prototype.clear;

  function isLocalStorage(storage) {
    try { return storage === window.localStorage; } catch { return false; }
  }

  function readLocal(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  function cleanMarkers(text) {
    return text.replace(MARKER_RE, '');
  }

  function writeBridgedToken(token) {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      setCookieToken(token);
    }
  }

  function removeBridgedToken() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      clearCookieToken();
      decorateLinks();
    }
  }

  Storage.prototype.setItem = function (key, value) {
    nativeSetItem.call(this, key, value);
    if (key === TOKEN_KEY && isLocalStorage(this)) {
      try { nativeSetItem.call(this, BRIDGED_KEY, '1'); } catch {}
      setCookieToken(String(value));
    }
  };

  Storage.prototype.removeItem = function (key) {
    nativeRemoveItem.call(this, key);
    if (key === TOKEN_KEY && isLocalStorage(this)) {
      try { nativeRemoveItem.call(this, BRIDGED_KEY); } catch {}
      clearCookieToken();
      decorateLinks();
    }
  };

  Storage.prototype.clear = function () {
    const hadToken = isLocalStorage(this) && readLocal(TOKEN_KEY) !== null;
    nativeClear.call(this);
    if (hadToken) {
      clearCookieToken();
      decorateLinks();
    }
  };

  function syncLocalFromBridge() {
    if (useCookieBridge) {
      const cookieToken = getCookieToken();
      const lsToken = readLocal(TOKEN_KEY);
      if (cookieToken) {
        if (cookieToken !== lsToken) writeBridgedToken(cookieToken);
      } else if (lsToken) {
        // Token salvo neste arquivo antes da ponte é adotado; token já ponteado sem
        // cookie indica saída (Sair/401) em outra página e é descartado.
        if (readLocal(BRIDGED_KEY)) removeBridgedToken();
        else writeBridgedToken(lsToken);
      }
    } else {
      const lsToken = readLocal(TOKEN_KEY);
      if (lsToken) setCookieToken(lsToken);
    }
  }

  function consumeHashMarker() {
    const hash = window.location.hash || '';
    if (!MARKER_RE.test(hash)) return false;
    MARKER_RE.lastIndex = 0;
    const cleanHash = cleanMarkers(hash);
    MARKER_RE.lastIndex = 0;
    const beforeToken = readLocal(TOKEN_KEY);
    const tokenMatch = hash.match(/#pf_token=([^#]*)/);
    if (tokenMatch) {
      let token = tokenMatch[1];
      try { token = decodeURIComponent(token); } catch {}
      if (token) writeBridgedToken(token);
    } else if (hash.includes(LOGOUT_MARKER)) {
      removeBridgedToken();
    }
    try {
      history.replaceState(null, '', window.location.pathname + window.location.search + cleanHash);
    } catch {}
    if (document.readyState !== 'loading' && readLocal(TOKEN_KEY) !== beforeToken) {
      window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY }));
    }
    return true;
  }

  if (!consumeHashMarker()) {
    syncLocalFromBridge();
  }
  window.addEventListener('hashchange', () => {
    consumeHashMarker();
  });
  window.addEventListener('pageshow', () => {
    if (!window.location.hash.includes(HASH_MARKER) && !window.location.hash.includes(LOGOUT_MARKER)) {
      syncLocalFromBridge();
    }
  });

  function currentToken() {
    return readLocal(TOKEN_KEY) || '';
  }

  function withToken(url) {
    if (typeof url !== 'string') return url;
    const token = currentToken();
    if (!token || url.indexOf(HASH_MARKER) !== -1) return url;
    try {
      const target = new URL(url, window.location.href);
      if (target.protocol !== 'file:') return url;
      return `${url}${HASH_MARKER}${encodeURIComponent(token)}`;
    } catch {
      return url;
    }
  }

  function decorateLink(link) {
    const rawHref = link.getAttribute('href');
    if (!rawHref || rawHref.startsWith('#')) return;
    const clean = cleanMarkers(rawHref);
    let target;
    try { target = new URL(clean, window.location.href); } catch { return; }
    if (target.protocol !== 'file:' || !/\.html$/i.test(target.pathname)) return;
    let next = withToken(clean);
    if (!useCookieBridge && next === clean) next = `${clean}${LOGOUT_MARKER}`;
    if (next !== rawHref) link.setAttribute('href', next);
  }

  function decorateLinks() {
    document.querySelectorAll('a[href]').forEach(decorateLink);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorateLinks, { once: true });
  } else {
    decorateLinks();
  }
  new MutationObserver(decorateLinks).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['href']
  });
  ['click', 'auxclick'].forEach(type => document.addEventListener(type, event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link) decorateLink(link);
  }, true));

  window.PFSession = { withToken };
})();
