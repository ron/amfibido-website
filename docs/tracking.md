# Conversion tracking

Visitors are tracked only after they click **Accept** in the cookie banner. Without that, no Google, Meta or TikTok script loads and no cookies are set.

## Files

| File | What it does |
|---|---|
| `_data/tracking.json` | Pixel IDs: `ga4`, `metaPixel`, `tiktokPixel`. An empty value turns that platform off. |
| `_includes/tracking.njk` | Included in the `<head>` of `base.njk`, `landing.njk` and `thankyou.njk`. Writes the config and banner text, sets Google Consent Mode v2 to "denied" by default, and loads `js/tracking.js`. |
| `js/tracking.js` | The banner, the stored choice, the pixel loaders and `amfTrack()`. |
| `i18n/*.json` → `consent` | Banner text in EN, NL, DE and IT. The rules pages use their own language. Other pages use the language stored in `amfibido_lang`, or English if none is stored. |

## Consent

- The choice is stored in `localStorage.amf_consent`, as `granted` or `denied`. Until the visitor chooses, the banner shows on every page.
- **Cookie settings** in every footer reopens the banner. Switching from Accept to Decline deletes the `_ga*`, `_fbp`/`_fbc` and `_ttp` cookies and reloads the page without the pixels.
- GA4 uses Consent Mode v2 in its *basic* setup. The defaults are denied, and `gtag.js` loads only after Accept, with a consent update to granted. As a result, Google gets no cookieless pings from people who decline. The *advanced* setup would send those pings for modelling, but it is harder to defend under GDPR.
- Events from before the visitor chooses wait in a queue. They are sent if the visitor accepts on that page and dropped if they decline.

## What fires where

| Page | GA4 | Meta | TikTok |
|---|---|---|---|
| Every page (after Accept) | `page_view` | `PageView` | `page` |
| `/shop/` on load | `view_item` (all 3 products) | `ViewContent` | `ViewContent` |
| `/shop/` "Proceed to Checkout" | `begin_checkout` | `InitiateCheckout` | `InitiateCheckout` |
| `/order-confirmation/?p=…` | `purchase` | `Purchase` | `Purchase` |
| `/thankyou/` (newsletter) | `generate_lead` | `Lead` | `Subscribe` |

Every event carries `currency: EUR`, a `value` taken from `_data/products.json`, and the product key (`game`, `game-playmats` or `bundle`) as the item or content ID.

- **Checkout:** after the events fire, the redirect to Stripe waits 300 ms so the beacons can leave. GA4 uses `transport_type: 'beacon'`. When there's no consent, the redirect happens at once.
- **Purchase:** `/order-confirmation/` reads `?p=<product key>` and, if present, `session_id`. The `session_id` becomes the GA4 `transaction_id`, the Meta `eventID` and the TikTok `event_id`, so the platforms can remove duplicates. A `sessionStorage` guard stops a reload from counting the same purchase twice. An unknown or missing `p` fires nothing.
- **TikTok:** the code sends `Purchase`. If TikTok Events Manager doesn't recognise it as a purchase, change `tt: "Purchase"` to `tt: "CompletePayment"` in `js/tracking.js`.

## UTM parameters

- GA4 reads the UTM tags from the landing URL by itself.
- `js/tracking.js` keeps the landing page's `utm_*` tags in `sessionStorage` for the visit. The shop adds them to the Stripe Payment Link URL, which lets Stripe record the campaign on the Checkout Session.
- `/video/` → `/landing/` and `/rules/` → `/rules/xx/` keep the query string.

## Stripe dashboard steps (manual)

There are 12 Payment Links: NL, DE, GB and the shared BE/EU group, each with 3 products (the URLs are in `shop.njk`). For **each** of them:

1. Open **Payment Links → (link) → Edit → After payment → "Don't show confirmation page" / redirect to your website**, and enter:
   `https://amfibido.com/order-confirmation/?p=<product>&session_id={CHECKOUT_SESSION_ID}`
   where `<product>` is `game`, `game-playmats` or `bundle`, depending on what the link sells. Type `{CHECKOUT_SESSION_ID}` exactly as shown: Stripe replaces it with the real ID.
2. In the same screen, turn on **Allow promotion codes**.

Without step 1, buyers stay on Stripe's own confirmation page and no purchase is ever recorded.

## TikTok pixel

1. Switch TikTok to a Business account and create a pixel in **TikTok Ads Manager → Assets → Events → Web events**. Choose "manual setup", not the partner integration.
2. Paste the pixel ID into `_data/tracking.json` → `tiktokPixel` and deploy.

## Testing

1. Run `npm start` and open DevTools → Network.
2. **Decline:** filter on `facebook|tiktok|google-analytics|googletagmanager`. There should be no requests and no `_ga`/`_fbp` cookies. Run `localStorage.removeItem('amf_consent')` to see the banner again.
3. **Accept:** `gtag/js`, `fbevents.js` and (once an ID is set) TikTok's `events.js` load. On `/shop/`, `g/collect?en=view_item` appears.
4. **Checkout:** on `/shop/`, choose View & Buy, tick the terms box and click Proceed. `g/collect?en=begin_checkout` should fire before Stripe opens (tick *Preserve log*). The Stripe URL should carry the `utm_*` tags.
5. **Purchase:** open `/order-confirmation/?p=bundle&session_id=cs_test_1`. There should be one `en=purchase` with `epn.value=39.99` and one `facebook.com/tr?ev=Purchase`. A reload should not fire them again.
6. **On the live site:** use Meta Events Manager → *Test events*, TikTok *Test events*, and GA4 *DebugView*. GA4's DebugView only shows a visit while Google Tag Assistant (tagassistant.google.com) is connected to it.

On the shop page, Meta sends its larger hits as a POST through a short-lived iframe, so they can be missing from DevTools' main request list. Meta's Test events view is the reliable check there.

## Banner switch

`_data/tracking.json` → `"consentBanner"`:
- `false` (current, since 13 Dec 2026, Ron's choice): no banner; GA4, Meta and TikTok load for every visitor. The "Cookie settings" footer links are hidden, and the terms page says how to block cookies in the browser.
- `true`: the consent banner shows and nothing loads until Accept. Turn this back on before scaling up ads, and restore the terms text in `terms.njk` section 12 (see git history).
