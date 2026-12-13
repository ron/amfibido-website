/*
 * Consent banner + consent-gated analytics (GA4, Meta Pixel, TikTok Pixel).
 * Config comes from window.AMF_TRACKING (rendered from _data/tracking.json by
 * _includes/tracking.njk). With "consentBanner": true nothing third-party loads until the
 * visitor accepts; with false (current setting) everything loads for every visitor.
 * Pages report conversions with window.amfTrack(); see docs/tracking.md.
 */
(function () {
  var CONSENT_KEY = "amf_consent"; // "granted" | "denied"
  var UTM_KEY = "amf_utm";
  var cfg = window.AMF_TRACKING || {};
  var i18n = window.AMF_CONSENT_I18N || {};
  var loaded = false;
  var queue = [];

  function store(kind, key, value) {
    try {
      if (value === undefined) return window[kind].getItem(key);
      window[kind].setItem(key, value);
    } catch (e) {}
    return null;
  }

  var bannerOn = cfg.consentBanner !== false;
  function consent() { return bannerOn ? store("localStorage", CONSENT_KEY) : "granted"; }

  // Keep the landing page's UTM tags for this visit so they can be forwarded to Stripe.
  (function rememberUtm() {
    var params = new URLSearchParams(window.location.search);
    var utm = {};
    var found = false;
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) {
      if (params.get(k)) { utm[k] = params.get(k); found = true; }
    });
    if (found) store("sessionStorage", UTM_KEY, JSON.stringify(utm));
  })();

  window.amfUtm = function () {
    try { return JSON.parse(store("sessionStorage", UTM_KEY)) || {}; } catch (e) { return {}; }
  };

  function loadScript(src) {
    var s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }

  function enable() {
    if (loaded) return;
    loaded = true;

    if (cfg.ga4) {
      gtag("consent", "update", {
        ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "granted"
      });
      gtag("js", new Date());
      gtag("config", cfg.ga4);
      loadScript("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(cfg.ga4));
    }

    if (cfg.metaPixel) {
      /* eslint-disable */
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
      n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
      document,'script','https://connect.facebook.net/en_US/fbevents.js');
      /* eslint-enable */
      fbq("init", cfg.metaPixel);
      fbq("track", "PageView");
    }

    if (cfg.tiktokPixel) {
      /* eslint-disable */
      !function (w, d, t) {
        w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=d.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=d.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
      }(window, document, "ttq");
      /* eslint-enable */
      ttq.load(cfg.tiktokPixel);
      ttq.page();
    }

    var pending = queue;
    queue = [];
    pending.forEach(function (args) { send.apply(null, args); });
  }

  // One event name per platform. product: { id, name, value }, or an array of them
  // (a list view: sent with value 0).
  var EVENTS = {
    view_item: { ga: "view_item", meta: "ViewContent", tt: "ViewContent" },
    begin_checkout: { ga: "begin_checkout", meta: "InitiateCheckout", tt: "InitiateCheckout" },
    purchase: { ga: "purchase", meta: "Purchase", tt: "Purchase" },
    lead: { ga: "generate_lead", meta: "Lead", tt: "Subscribe" }
  };

  function send(name, product, opts) {
    var ev = EVENTS[name];
    opts = opts || {};
    var items = Array.isArray(product) ? product : (product && product.id ? [product] : []);
    var value = items.length === 1 ? Number(items[0].value) || 0 : 0;
    var currency = "EUR";

    if (cfg.ga4 && window.gtag) {
      var gaParams = { currency: currency, value: value, transport_type: "beacon" };
      if (items.length) gaParams.items = items.map(function (p) {
        return { item_id: p.id, item_name: p.name, price: Number(p.value) || 0, quantity: 1 };
      });
      if (opts.transactionId) gaParams.transaction_id = opts.transactionId;
      gtag("event", ev.ga, gaParams);
    }
    if (cfg.metaPixel && window.fbq) {
      var metaParams = { value: value, currency: currency };
      if (items.length) {
        metaParams.content_ids = items.map(function (p) { return p.id; });
        metaParams.content_type = "product";
        if (items.length === 1) { metaParams.content_name = items[0].name; metaParams.num_items = 1; }
      }
      fbq("track", ev.meta, metaParams, opts.transactionId ? { eventID: opts.transactionId } : undefined);
    }
    if (cfg.tiktokPixel && window.ttq) {
      var ttParams = { value: value, currency: currency };
      if (items.length) ttParams.contents = items.map(function (p) {
        return { content_id: p.id, content_name: p.name, content_type: "product", price: Number(p.value) || 0, quantity: 1 };
      });
      ttq.track(ev.tt, ttParams, opts.transactionId ? { event_id: opts.transactionId } : undefined);
    }
    if (opts.onSent) opts.onSent();
  }

  /*
   * amfTrack(name, product, opts) -> true if the event was sent now.
   * Without a decision yet, the event waits and is sent if the visitor accepts
   * on this page. After a decline it is dropped.
   */
  window.amfTrack = function (name, product, opts) {
    if (!EVENTS[name]) return false;
    var state = consent();
    if (state === "granted") { enable(); send(name, product, opts); return true; }
    if (state !== "denied") queue.push([name, product, opts]);
    return false;
  };

  // Calls made by inline page scripts before this file loaded (see _includes/tracking.njk).
  (window.__amfQ || []).forEach(function (args) { window.amfTrack.apply(null, args); });
  window.__amfQ = [];

  // ---------- Banner ----------

  function lang() {
    var hint = document.documentElement.getAttribute("data-rules-lang") || store("localStorage", "amfibido_lang");
    return i18n[hint] ? hint : "en";
  }

  function clearCookies() {
    var host = window.location.hostname;
    var domains = ["", host, "." + host, "." + host.split(".").slice(-2).join(".")];
    document.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (!/^(_ga|_gid|_gat|_fbp|_fbc|_ttp|_tt_)/.test(name)) return;
      domains.forEach(function (d) {
        document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + (d ? "; domain=" + d : "");
      });
    });
  }

  var banner = null;

  function decide(granted) {
    var was = consent();
    store("localStorage", CONSENT_KEY, granted ? "granted" : "denied");
    hideBanner();
    if (granted) { enable(); return; }
    queue = [];
    clearCookies();
    // Scripts are already running on this page: reload without them.
    if (was === "granted") window.location.reload();
  }

  function hideBanner() {
    if (banner) { banner.remove(); banner = null; }
  }

  function showBanner() {
    if (banner) return;
    var t = i18n[lang()] || i18n.en;
    if (!t) return;

    if (!document.getElementById("amf-consent-style")) {
      var style = document.createElement("style");
      style.id = "amf-consent-style";
      style.textContent =
        "#amf-consent{position:fixed;left:16px;bottom:16px;z-index:70;max-width:360px;background:#1a4a1c;color:#fff;" +
        "border:1px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);padding:16px;" +
        "font:14px/1.45 'Plus Jakarta Sans',system-ui,sans-serif}" +
        "#amf-consent p{margin:0 0 12px;color:rgba(255,255,255,.9)}" +
        "#amf-consent a{color:#fff;text-decoration:underline}" +
        "#amf-consent .amf-row{display:flex;gap:8px}" +
        "#amf-consent button{flex:1;padding:9px 12px;border:0;border-radius:8px;font-weight:600;font-size:14px;cursor:pointer}" +
        "#amf-consent .amf-yes{background:#ff6b1f;color:#fff}#amf-consent .amf-yes:hover{background:#e55a10}" +
        "#amf-consent .amf-no{background:rgba(255,255,255,.14);color:#fff}#amf-consent .amf-no:hover{background:rgba(255,255,255,.24)}" +
        "@media (max-width:640px){#amf-consent{left:12px;right:12px;bottom:12px;max-width:none}}";
      document.head.appendChild(style);
    }

    banner = document.createElement("div");
    banner.id = "amf-consent";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-live", "polite");
    banner.setAttribute("aria-label", t.label);

    var p = document.createElement("p");
    p.textContent = t.text + " ";
    var link = document.createElement("a");
    link.href = "/terms/#cookies";
    link.textContent = t.privacy;
    p.appendChild(link);

    var row = document.createElement("div");
    row.className = "amf-row";
    var no = document.createElement("button");
    no.type = "button";
    no.className = "amf-no";
    no.textContent = t.decline;
    no.addEventListener("click", function () { decide(false); });
    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "amf-yes";
    yes.textContent = t.accept;
    yes.addEventListener("click", function () { decide(true); });
    row.appendChild(no);
    row.appendChild(yes);

    banner.appendChild(p);
    banner.appendChild(row);
    document.body.appendChild(banner);
  }

  window.amfConsent = { show: showBanner, get: consent };

  function init() {
    if (!bannerOn) { enable(); return; }
    document.querySelectorAll("[data-consent-open]").forEach(function (el) {
      var t = i18n[lang()];
      if (t && el.hasAttribute("data-consent-label")) el.textContent = t.settings;
      el.addEventListener("click", function (e) { e.preventDefault(); showBanner(); });
    });
    var state = consent();
    if (state === "granted") enable();
    else if (state === "denied") clearCookies();
    else showBanner();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
