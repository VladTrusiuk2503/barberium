import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');
const assetsDir = path.join(publicDir, '_assets');

const TRANSFORM_MARKER = '<!-- barberium-transform:v1 -->';

const MARKETING_PAGES = [
  'home/index.html',
  'pricing/index.html',
  'features/index.html',
  'instruction/index.html',
  'features/online-booking/index.html',
  'features/scheduling/index.html',
  'features/clients/index.html',
  'features/reminders/index.html',
  'features/no-show-protection/index.html',
  'features/staff-app/index.html',
  'features/reports/index.html',
  'features/booking-widget/index.html',
  'features/multi-location/index.html',
  'alternatives/booksy/index.html',
  'alternatives/squire/index.html',
];

const DC_LINK_MAP = {
  'Barberium Landing.dc.html#top': '/',
  'Barberium Landing.dc.html': '/',
  'Barberium Features.dc.html': '/features',
  'Barberium Pricing.dc.html#plan': '/onboarding',
  'Barberium Pricing.dc.html': '/pricing',
  'Barberium Setup Guide.dc.html': '/instruction',
  'Barberium Login.dc.html': '/login',
  'Barberium Feature - Online Booking.dc.html': '/features/online-booking',
  'Barberium Feature - Scheduling.dc.html': '/features/scheduling',
  'Barberium Feature - Client Management.dc.html': '/features/clients',
  'Barberium Feature - Reminders.dc.html': '/features/reminders',
  'Barberium Feature - No-Show Protection.dc.html': '/features/no-show-protection',
  'Barberium Feature - Staff App.dc.html': '/features/staff-app',
  'Barberium Feature - Reports.dc.html': '/features/reports',
  'Barberium Feature - Booking Widget.dc.html': '/features/booking-widget',
  'Barberium Feature - Multi-Location.dc.html': '/features/multi-location',
  'Barberium vs Booksy.dc.html': '/alternatives/booksy',
  'Barberium vs Squire.dc.html': '/alternatives/squire',
};

const FEATURE_MEDIA = {
  'features/online-booking': [{ type: 'video', src: '/proof/booking-live.mp4', poster: '/proof/booking-live.png' }],
  'features/no-show-protection': [{ type: 'video', src: '/proof/noshow-stripe.mp4', poster: '/proof/noshow-stripe.png' }],
  'features/reminders': [{ type: 'video', src: '/proof/email-reminders.mp4', poster: '/proof/email-reminders.png' }],
  'features/reports': [{ type: 'video', src: '/proof/export-data.mp4', poster: '/proof/export-data.png' }],
  'features/scheduling': [{ type: 'video', src: '/proof/setup-services.mp4', poster: '/proof/setup-services.png' }],
  'features/staff-app': [{ type: 'image', src: '/proof/qr-login.png' }],
  'features/clients': [{ type: 'image', src: '/proof/clients-database.png' }],
  'features/booking-widget': [{ type: 'image', src: '/proof/embed-widget.png' }],
  'features/multi-location': [{ type: 'image', src: '/proof/locations-addon.png' }],
};

// Setup-guide steps → real product footage/screens shown under each step (in order).
const INSTRUCTION_STEP_MEDIA = [
  { type: 'video', src: '/proof/setup-services.mp4', poster: '/proof/setup-services.png' }, // 1 Add services
  { type: 'video', src: '/proof/setup-masters.mp4', poster: '/proof/setup-masters.png' }, // 2 Add barbers
  { type: 'video', src: '/proof/booking-live.mp4', poster: '/proof/booking-live.png' }, // 3 Brand booking page
  { type: 'video', src: '/proof/email-reminders.mp4', poster: '/proof/email-reminders.png' }, // 4 Email reminders
  { type: 'video', src: '/proof/noshow-stripe.mp4', poster: '/proof/noshow-stripe.png' }, // 5 Connect Stripe
  { type: 'image', src: '/proof/embed-widget.png' }, // 6 Share booking link / embed
];

const MIME_EXT = {
  'font/woff2': 'woff2',
  'text/javascript': 'js',
  'text/jsx': 'jsx',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/svg+xml': 'svg',
  'text/css': 'css',
};

const LOADING_ICON = `<img src="/loading-icon.png" alt="Barberium" width="512" height="512" style="width:min(56vw,300px);height:auto;object-fit:contain;display:block;" />`;

// Favicon links live in the raw <head> via inject-static-seo.mjs so non-JS
// crawlers (Google/Bing favicon bots, social previews) can see them.

const SHARED_CSS = `
${TRANSFORM_MARKER}
<style id="barberium-transform-css">
/* CTA hover — color only */
.nav-cta:hover,.glow-btn:hover,a[style*="background:var(--accent)"]:hover,a[style*="background: var(--accent)"]:hover{
  background:var(--accent-dark)!important;
  transform:none!important;
  box-shadow:none!important;
}
.glow-btn{box-shadow:none!important;transition:background .15s!important;}
.glow-media{box-shadow:0 18px 40px -18px rgba(0,0,0,0.2)!important;transition:none!important;}
.glow-media:hover{box-shadow:0 18px 40px -18px rgba(0,0,0,0.2)!important;}
.ig-dm-cta{background:#fff!important;color:var(--ink)!important;border:1.5px solid #fff!important;}
.ig-dm-cta:hover{background:#fff!important;border-color:#fff!important;color:var(--ink)!important;}
.hero-cta-row{display:flex!important;flex-direction:row!important;flex-wrap:wrap!important;justify-content:center!important;align-items:center!important;gap:12px!important;}

/* Sticky header — stays pinned while scrolling */
.site-header{position:fixed!important;}

/* Hamburger — no blue tap/focus highlight on mobile */
.nav-hamburger{-webkit-tap-highlight-color:transparent!important;-webkit-touch-callout:none;user-select:none;outline:none!important;}
.nav-hamburger:focus,.nav-hamburger:focus-visible,.nav-hamburger:active{outline:none!important;background:transparent!important;box-shadow:none!important;}

/* Media — show real proof footage inside frames (not cropped away) */
/* Hero demo: custom video player (no native browser controls) */
.hero-player{position:relative;width:100%;max-width:920px;margin:0 auto;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);box-shadow:0 30px 60px -24px rgba(0,0,0,0.55);background:#0E1420;line-height:0;}
.hero-player .hero-video-el{display:block!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:#0E1420;cursor:pointer;}
.hp-bigplay{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:78px;height:78px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#0E1420;background:rgba(255,255,255,0.92);box-shadow:0 12px 34px -10px rgba(0,0,0,0.55);transition:opacity .2s,transform .2s,background .2s;z-index:3;}
.hp-bigplay:hover{background:#fff;transform:translate(-50%,-50%) scale(1.06);}
.hp-bigplay svg{display:block;}
.hero-player.is-playing .hp-bigplay{opacity:0;pointer-events:none;transform:translate(-50%,-50%) scale(0.82);}
.hero-player.is-playing:hover .hp-bigplay{opacity:1;pointer-events:auto;transform:translate(-50%,-50%) scale(1);}
.hp-controls{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;align-items:center;gap:12px;padding:30px 16px 13px;line-height:1;background:linear-gradient(to top,rgba(6,10,18,0.85),rgba(6,10,18,0.35) 55%,rgba(6,10,18,0));opacity:0;transform:translateY(6px);transition:opacity .2s,transform .2s;}
.hero-player:hover .hp-controls,.hero-player.is-paused .hp-controls,.hero-player:focus-within .hp-controls,.hero-player.is-scrubbing .hp-controls{opacity:1;transform:translateY(0);}
.hp-btn{flex:none;border:0;background:transparent;color:#fff;cursor:pointer;padding:5px;display:flex;align-items:center;justify-content:center;border-radius:8px;transition:background .15s,transform .15s;-webkit-tap-highlight-color:transparent;}
.hp-btn:hover{background:rgba(255,255,255,0.18);transform:scale(1.06);}
.hp-btn svg{display:block;}
/* Exactly one icon per state — driven by the player's play/pause class so it
   never depends on the [hidden] attribute (which author CSS can override). */
.hero-player .hp-ic-pause,.hero-player .hp-ic-bigpause{display:none;}
.hero-player.is-playing .hp-ic-play,.hero-player.is-playing .hp-ic-bigplay{display:none;}
.hero-player.is-playing .hp-ic-pause,.hero-player.is-playing .hp-ic-bigpause{display:block;}
.hp-time{flex:none;min-width:36px;text-align:center;color:#fff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;opacity:.92;}
.hp-seek{flex:1 1 auto;height:16px;display:flex;align-items:center;cursor:pointer;touch-action:none;}
.hp-seek__track{position:relative;width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.28);transition:height .12s;}
.hp-seek:hover .hp-seek__track,.hp-seek:focus-visible .hp-seek__track,.hero-player.is-scrubbing .hp-seek__track{height:6px;}
.hp-seek__fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:999px;background:var(--accent,#2196F3);}
.hp-seek__thumb{position:absolute;top:50%;left:0;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,0.45);transform:translate(-50%,-50%) scale(0);transition:transform .12s;}
.hp-seek:hover .hp-seek__thumb,.hp-seek:focus-visible .hp-seek__thumb,.hero-player.is-scrubbing .hp-seek__thumb{transform:translate(-50%,-50%) scale(1);}
.hp-seek:focus{outline:none;}
.hero-player:fullscreen{width:100%;max-width:none;border:0;border-radius:0;display:flex;align-items:center;justify-content:center;}
.hero-player:fullscreen .hero-video-el{height:100%!important;width:auto!important;max-width:100%!important;object-fit:contain;}
.hero-media-wrap{border-radius:14px;overflow:hidden;box-shadow:0 30px 60px -28px rgba(45,55,72,0.28);}
.hero-media-wrap video{width:100%!important;height:auto!important;display:block!important;}
/* Proof media hugs its own size — no letterbox bars around it */
.glow-media{aspect-ratio:auto!important;background:transparent!important;}
.glow-media video,.glow-media img{width:100%!important;height:auto!important;object-fit:contain!important;display:block!important;background:transparent!important;border-radius:inherit;}
.glow-media:empty{min-height:180px;background:#0E1420;}
#features .glow-media{margin:0 -28px -28px!important;width:auto!important;border-radius:0 0 16px 16px!important;overflow:hidden;}
#features .feat-lead .glow-media{margin:0 -36px -36px!important;border-radius:0 0 20px 20px!important;}
#features .glow-media video,#features .glow-media img{object-fit:cover!important;}

/* FAQ accordion */
.faq-accordion{display:grid;grid-template-columns:repeat(2,1fr);gap:0 48px;}
.faq-item{border-top:1px solid var(--border);padding:0;}
.faq-item summary{
  list-style:none;cursor:pointer;font-weight:700;font-size:16.5px;color:var(--ink);
  padding:24px 28px 24px 0;position:relative;user-select:none;
}
.faq-item summary::-webkit-details-marker{display:none;}
.faq-item summary::after{
  content:'';position:absolute;right:4px;top:50%;width:8px;height:8px;
  border-right:2px solid var(--ink-soft);border-bottom:2px solid var(--ink-soft);
  transform:translateY(-60%) rotate(45deg);transition:transform .2s ease;
}
.faq-item[open] summary::after{transform:translateY(-30%) rotate(-135deg);}
.faq-item p{font-size:14.5px;line-height:1.6;color:var(--text);margin:0;padding:0 0 24px;}

/* Feature media section */
.feature-media-section{background:var(--surface);border-top:1px solid var(--border);}
.feature-media-inner{max-width:960px;margin:0 auto;padding:64px 32px;display:flex;flex-direction:column;gap:24px;}
.feature-media-frame{border-radius:14px;overflow:hidden;box-shadow:0 30px 60px -28px rgba(45,55,72,0.28);background:#fff;}
.feature-media-frame video,.feature-media-frame img{display:block;width:100%;height:auto;}

/* Setup-guide per-step media */
.step-media{margin-top:18px;border-radius:12px;overflow:hidden;box-shadow:0 18px 40px -22px rgba(45,55,72,0.3);background:#fff;border:1px solid var(--border);}
.step-media video,.step-media img{display:block;width:100%;height:auto;}

/* Paddle footer */
.paddle-mor-notice{font-size:13px;line-height:1.65;color:rgba(255,255,255,0.65);max-width:420px;margin:0 0 12px;}
.paddle-mor-notice strong{color:#fff;}

/* Why section — Voiceflow-style omni tabs */
.why-omni{background:var(--surface);border-top:1px solid var(--border);border-bottom:1px solid var(--border);}
.why-omni__inner{max-width:1200px;margin:0 auto;padding:88px 32px;}
.why-omni__layout{display:grid;grid-template-columns:minmax(0,1.22fr) minmax(0,0.78fr);gap:48px;align-items:center;}
.why-omni__media{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#0E1420;box-shadow:0 30px 60px -28px rgba(45,55,72,0.28);border:1px solid var(--border);}
.why-omni__image{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity 300ms ease-in-out;background:#0E1420;}
.why-omni__image.is-active{opacity:1;}
.why-omni__intro{margin-bottom:28px;}
.why-omni__tag{font-weight:600;font-size:13px;color:var(--accent);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;}
.why-omni__title{font-weight:700;letter-spacing:-0.02em;color:var(--ink);line-height:1.12;font-size:clamp(28px,3.4vw,40px);margin:0;}
.why-omni__tabs{display:flex;flex-direction:column;gap:0;}
.why-omni__tab{display:block;width:100%;text-align:left;background:transparent;border:0;border-top:1px solid var(--border);padding:0;cursor:pointer;color:inherit;font:inherit;}
.why-omni__tab:last-child{border-bottom:1px solid var(--border);}
.why-omni__progress{height:2px;background:rgba(33,150,243,0.12);overflow:hidden;}
.why-omni__progress-fill{width:0;height:100%;background:var(--accent);opacity:0;transition:width 8s ease,opacity 200ms ease;}
.why-omni__tab.is-active .why-omni__progress-fill{width:100%;opacity:1;}
.why-omni__tab-inner{padding:18px 4px 20px;}
.why-omni__tab-header{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.why-omni__tab-header-left{display:flex;align-items:center;gap:10px;min-width:0;}
.why-omni__dot{width:6px;height:6px;border-radius:50%;background:var(--accent);opacity:0;flex-shrink:0;transition:opacity 280ms ease;}
.why-omni__tab.is-active .why-omni__dot{opacity:1;}
.why-omni__tab-label{font-weight:600;font-size:16px;color:var(--ink);line-height:1.35;}
.why-omni__chevron{display:flex;align-items:center;justify-content:center;color:var(--ink-soft);transition:transform 300ms ease;flex-shrink:0;}
.why-omni__tab.is-active .why-omni__chevron{transform:rotate(180deg);}
.why-omni__tab-text{font-size:14.5px;line-height:1.6;color:var(--text);margin:0;max-height:0;overflow:hidden;opacity:0;transition:max-height 300ms ease,opacity 300ms ease,margin 300ms ease;}
.why-omni__tab.is-active .why-omni__tab-text{margin-top:12px;max-height:8rem;opacity:1;}
.why-omni__tab-media--mobile{display:none;margin-top:14px;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:#0E1420;}
.why-omni__tab-media--mobile img,.why-omni__tab-media--mobile video{display:block;width:100%;height:auto;}

/* Go-live — Runway-style onboarding steps on accent background */
.golive{background:var(--accent);color:#fff;}
.golive__inner{max-width:1200px;margin:0 auto;padding:104px 32px;display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);gap:64px;align-items:start;}
.golive__intro-eyebrow{font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:0.08em;color:rgba(255,255,255,0.7);margin-bottom:16px;}
.golive__title{font-weight:700;letter-spacing:-0.02em;line-height:1.12;font-size:clamp(30px,3.6vw,44px);margin:0 0 18px;color:#fff;}
.golive__lead{font-size:17px;line-height:1.6;color:rgba(255,255,255,0.85);margin:0 0 28px;max-width:420px;}
.golive__note{font-size:14.5px;line-height:1.6;color:rgba(255,255,255,0.72);margin:0 0 22px;max-width:420px;}
.golive__note a{color:#fff;text-decoration:underline;text-underline-offset:2px;}
.golive__cta{font-weight:600;font-size:16px;background:#fff;color:var(--accent);padding:14px 28px;border-radius:12px;display:inline-block;transition:opacity .15s;}
.golive__cta:hover{opacity:0.9;}
.golive__steps{display:flex;flex-direction:column;}
.golive__step{display:grid;grid-template-columns:auto 1fr;gap:22px;padding:26px 0;border-top:1px solid rgba(255,255,255,0.2);}
.golive__step:last-child{border-bottom:1px solid rgba(255,255,255,0.2);}
.golive__step-num{font-weight:700;font-size:22px;line-height:1;color:rgba(255,255,255,0.55);font-variant-numeric:tabular-nums;padding-top:2px;}
.golive__step-body{min-width:0;}
.golive__step-label{font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:rgba(255,255,255,0.65);margin-bottom:7px;}
.golive__step-title{font-weight:700;font-size:20px;line-height:1.25;color:#fff;margin:0 0 8px;}
.golive__step-text{font-size:15px;line-height:1.6;color:rgba(255,255,255,0.82);margin:0;}
.golive__step-meta{display:inline-block;margin-top:14px;font-size:12.5px;color:rgba(255,255,255,0.75);background:rgba(255,255,255,0.14);border-radius:999px;padding:4px 12px;font-variant-numeric:tabular-nums;}

/* Mobile */
@media(max-width:768px){
  .site-nav{display:grid!important;grid-template-columns:auto 1fr auto;align-items:stretch!important;height:56px;padding:0 0 0 4px!important;overflow:hidden;}
  .nav-hamburger{display:flex!important;order:1;align-self:center;}
  .nav-logo{order:2;justify-self:center;align-self:center;position:static!important;transform:none!important;margin:0!important;}
  .nav-logo .font-display{display:none!important;}
  .nav-links-desktop{display:none!important;}
  .nav-right{order:3;align-items:stretch!important;margin-left:0!important;}
  .nav-right a:not(.nav-cta){display:none!important;}
  .nav-cta{align-self:stretch!important;height:auto!important;padding:0 22px!important;font-size:14.5px!important;border-radius:0 17px 17px 0!important;}
  .faq-accordion{grid-template-columns:1fr!important;gap:0!important;}
  .feature-media-inner{padding:40px 20px;}
  [style*="grid-template-columns:1.4fr auto"]{grid-template-columns:1fr!important;}
  [style*="grid-template-columns:repeat(2,1fr)"]{grid-template-columns:1fr!important;}
  [style*="grid-template-columns:repeat(3,1fr)"]{grid-template-columns:1fr!important;}
  [style*="grid-template-columns:repeat(4,1fr)"]{grid-template-columns:repeat(2,1fr)!important;}
  .why-omni__inner{padding:56px 20px;}
  .why-omni__layout{grid-template-columns:1fr;gap:32px;}
  .why-omni__media{display:none;}
  .why-omni__tab.is-active .why-omni__tab-media--mobile{display:block;}
  .why-omni__tab.is-active .why-omni__tab-text{max-height:12rem;}
  .golive__inner{grid-template-columns:1fr;gap:40px;padding:64px 20px;}
  .golive__lead,.golive__note{max-width:none;}
  /* Hero H1 — keep to exactly two lines (one per <br> half) on phones */
  #top h1{font-size:clamp(20px,5.7vw,28px)!important;letter-spacing:-0.02em!important;}
  #top h1 br{display:inline;}
  /* Hero video — break out to the FULL viewport width on phones */
  #top > [style*="padding:0 32px 190px"]{padding:0 0 72px!important;max-width:none!important;}
  #top .hero-player{width:100vw!important;max-width:100vw!important;margin-left:calc(50% - 50vw)!important;margin-right:calc(50% - 50vw)!important;border-radius:0!important;border-left:0!important;border-right:0!important;}
  .hp-controls{gap:8px!important;padding:24px 10px 10px!important;}
  .hp-time{font-size:11.5px!important;min-width:30px!important;}
  .hp-bigplay{width:62px!important;height:62px!important;}
  /* Footer — single left-aligned column of links, no dot separators */
  footer[data-screen-label="Footer"] > div:first-child{padding:40px 20px 26px!important;gap:22px!important;}
  footer[data-screen-label="Footer"] [data-barberium-footer-bottom]{padding:18px 20px 6px!important;}
  footer[data-screen-label="Footer"] nav{flex-direction:column!important;flex-wrap:nowrap!important;align-items:flex-start!important;gap:12px!important;font-size:15px!important;}
  footer[data-screen-label="Footer"] nav > span{display:none!important;}
  /* Features — drop the card chrome, let media go big */
  #features{padding:56px 16px 24px!important;}
  #features [style*="1px solid var(--border)"]{background:transparent!important;border:0!important;padding:0!important;border-radius:0!important;}
  #features .glow-media,#features .feat-lead .glow-media{margin:0!important;border-radius:14px!important;}
}
</style>`;

const HOME_MEDIA_SLOTS = {
  'demo-video-poster': { type: 'video', src: '/barberiumvideo.mp4', poster: '/proof/booking-live.png' },
  'poster-online-booking': { type: 'video', src: '/proof/booking-live.mp4', poster: '/proof/booking-live.png' },
  'poster-barbers-management': { type: 'video', src: '/proof/setup-masters.mp4', poster: '/proof/setup-masters.png' },
  'proof-clients-database': { type: 'image', src: '/proof/clients-database.png' },
  'poster-email-reminders': { type: 'video', src: '/proof/email-reminders.mp4', poster: '/proof/email-reminders.png' },
  'poster-stripe-no-show': { type: 'video', src: '/proof/noshow-stripe.mp4', poster: '/proof/noshow-stripe.png' },
  'proof-reports-analytics': { type: 'image', src: '/proof/reports-analytics.png' },
  'proof-qr-login': { type: 'image', src: '/proof/qr-login.png' },
  'proof-embed-widget': { type: 'image', src: '/proof/embed-widget.png' },
  'poster-import-export': { type: 'video', src: '/proof/import-appointments.mp4', poster: '/proof/import-appointments.png' },
  'proof-discounts-promos': { type: 'image', src: '/proof/discounts-promos.png' },
};

// Hero product demo — bespoke video player with custom controls (no native
// browser chrome). Rebuilt from the fixed padding-wrapper marker each run so
// the transform stays idempotent.
const HERO_PLAYER_BLOCK = `<div style="position:relative;z-index:1;max-width:1400px;margin:0 auto;padding:0 32px 190px;">
      <div class="hero-player" data-hero-player>
        <video class="hero-video-el" src="/barberiumvideo.mp4" autoplay muted loop playsinline preload="auto" aria-label="Barberium product demo"></video>
        <button type="button" class="hp-bigplay" aria-label="Play / pause">
          <svg class="hp-ic-bigplay" viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>
          <svg class="hp-ic-bigpause" viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>
        </button>
        <div class="hp-controls">
          <button type="button" class="hp-btn hp-toggle" aria-label="Play / pause">
            <svg class="hp-ic-play" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>
            <svg class="hp-ic-pause" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>
          </button>
          <span class="hp-time hp-cur">0:00</span>
          <div class="hp-seek" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
            <div class="hp-seek__track"><div class="hp-seek__fill"></div><div class="hp-seek__thumb"></div></div>
          </div>
          <span class="hp-time hp-dur">0:00</span>
          <button type="button" class="hp-btn hp-fs" aria-label="Fullscreen">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"></path></svg>
          </button>
        </div>
      </div>
      </div>
  </section>`;

// The DesignCanvas runtime re-renders the template through React, which knows
// `muted` and `loop` as real booleans and reads a valueless attribute as the
// empty string — falsy. Both get dropped, and an unmuted video is not allowed
// to autoplay. Give them a truthy value so they survive the round trip.
function normalizeVideoBooleans(tpl) {
  return tpl.replace(/<video\b[^>]*>/gi, (tag) =>
    tag
      .replace(/\smuted(?=[\s>])/gi, ' muted="muted"')
      .replace(/\sloop(?=[\s>])/gi, ' loop="loop"')
  );
}

function mediaElement(media) {
  if (media.type === 'video') {
    const poster = media.poster ? ` poster="${media.poster}"` : '';
    return `<video class="proof-video" src="${media.src}" autoplay muted loop playsinline preload="metadata"${poster} aria-label="Barberium feature preview"></video>`;
  }
  return `<img class="proof-image" src="${media.src}" alt="Barberium feature preview" loading="lazy">`;
}

function replaceAllImageSlots(tpl, slotMap) {
  let out = tpl;
  // Catch any remaining image-slot placeholders (self-closing or paired).
  out = out.replace(/<image-slot\b[^>]*\/?>(?:\s*<\/image-slot>)?/gi, (tag) => {
    const idMatch = tag.match(/\bid="([^"]+)"/i);
    const id = idMatch?.[1];
    if (id && slotMap[id]) return mediaElement(slotMap[id]);
    return tag;
  });
  return out;
}

function wireHomeMediaSlots(tpl) {
  let out = replaceAllImageSlots(tpl, HOME_MEDIA_SLOTS);

  // Hero demo — rebuild the demo container with a custom-controls video player
  out = out.replace(
    /<div style="position:relative;z-index:1;max-width:1400px;margin:0 auto;padding:0 32px 190px;">[\s\S]*?<\/section>/,
    HERO_PLAYER_BLOCK
  );

  // Preview section dashboard clip
  out = out.replace(
    /<div class="hero-media-wrap">[\s\S]*?<\/div>/,
    `<div class="hero-media-wrap">
  <video class="proof-video" src="/barberiumvideo.mp4" autoplay muted loop playsinline preload="metadata" poster="/proof/booking-live.png" aria-label="Barberium dashboard preview"></video>
</div>`
  );

  // Normalize any glow-media videos that still use nested <source>
  out = out.replace(
    /<video([^>]*?)>\s*<source src="(\/[^"]+\.mp4)"[^>]*>\s*<\/video>/gi,
    '<video$1 src="$2"></video>'
  );

  // Remove leftover play-button overlays and VIDEO labels inside glow-media
  out = out.replace(
    /<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">[\s\S]*?<\/div>\s*<div style="position:absolute;left:10px;bottom:10px;[^"]*">VIDEO[^<]*<\/div>/g,
    ''
  );

  return out;
}

function wirePricingMediaSlots(tpl) {
  let out = tpl;
  out = out.replace(
    /<image-slot id="([^"]+)"[^>]*><\/image-slot>/g,
    (match, id) => {
      const base = id.replace(/^proof-/, '').replace(/^poster-/, '');
      const png = `/proof/${base}.png`;
      if (id.includes('video') || id.includes('poster')) {
        const mp4 = `/proof/${base}.mp4`;
        return `<video autoplay muted loop playsinline poster="${png}" style="width:100%;height:100%;object-fit:cover;display:block;"><source src="${mp4}" type="video/mp4"></video>`;
      }
      return `<img src="${png}" alt="Barberium" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">`;
    }
  );
  return out;
}

const HOME_VIDEO_HTML = `<div class="hero-media-wrap">
  <video class="proof-video" src="/barberiumvideo.mp4" autoplay muted loop playsinline preload="metadata" poster="/proof/booking-live.png" aria-label="Barberium dashboard preview"></video>
</div>`;

const PADDLE_FOOTER_NOTICE = `<p class="paddle-mor-notice">Our order process is conducted by our online reseller <strong>Paddle.com</strong>. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns.</p>`;

const FOOTER_BOTTOM_ROW = `<div style="position:relative;z-index:1;max-width:1200px;margin:0 auto;padding:22px 32px 4px;border-top:1px solid rgba(255,255,255,0.1);display:flex;flex-direction:column;gap:8px;font-size:13px;color:rgba(255,255,255,0.55);">
    <p style="margin:0;line-height:1.6;">Payments are processed by <strong style="color:#fff;">Paddle.com</strong>, the Merchant of Record. For billing support, visit <a href="https://paddle.net" target="_blank" rel="noopener noreferrer" style="color:#6EC1FF;">paddle.net</a> or email <a href="mailto:support@barberium.app" style="color:#6EC1FF;">support@barberium.app</a>.</p>
    <span>© 2026 Barberium. Operated by Vladyslav Trusiuk.</span>
  </div>`;

/** @type {Map<string, string>} */
const assetHashToUrl = new Map();

function extractScriptBlock(html, type) {
  const tag = `<script type="${type}">`;
  const start = html.indexOf(tag);
  if (start < 0) return null;
  const contentStart = start + tag.length;
  const end = html.indexOf('</script>', contentStart);
  if (end < 0) return null;
  return {
    start,
    end: end + '</script>'.length,
    content: html.slice(contentStart, end),
    tag,
  };
}

function gunzipBase64(data) {
  const buf = Buffer.from(data, 'base64');
  return zlib.gunzipSync(buf);
}

function extForMime(mime) {
  return MIME_EXT[mime] || mime.split('/').pop().replace(/[^a-z0-9]/gi, '') || 'bin';
}

function externalizeManifest(manifest) {
  const next = {};
  for (const [uuid, entry] of Object.entries(manifest)) {
    if (entry.url) {
      next[uuid] = entry;
      continue;
    }
    if (!entry.data) {
      next[uuid] = entry;
      continue;
    }

    const raw = entry.compressed ? gunzipBase64(entry.data) : Buffer.from(entry.data, 'base64');
    const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
    const ext = extForMime(entry.mime);
    const filename = `${hash}.${ext}`;
    const filePath = path.join(assetsDir, filename);
    const publicUrl = `/_assets/${filename}`;

    if (!assetHashToUrl.has(hash)) {
      fs.mkdirSync(assetsDir, { recursive: true });
      if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, raw);
      }
      assetHashToUrl.set(hash, publicUrl);
    }

    next[uuid] = { mime: entry.mime, url: assetHashToUrl.get(hash) };
  }
  return next;
}

function rewriteLinks(tpl) {
  let out = tpl;

  for (const [from, to] of Object.entries(DC_LINK_MAP)) {
    out = out.split(`href="${from}"`).join(`href="${to}"`);
  }

  out = out.replace(/href="#top"/g, 'href="/"');
  out = out.replace(/href="#cta"/g, 'href="/onboarding"');

  out = out.replace(/href="#">Terms<\/a>/g, 'href="/terms">Terms</a>');
  out = out.replace(/href="#">Privacy<\/a>/g, 'href="/privacy">Privacy</a>');
  out = out.replace(/href="#">Refund<\/a>/g, 'href="/refund">Refund</a>');
  out = out.replace(/href="#">Refund Policy<\/a>/g, 'href="/refund">Refund Policy</a>');

  out = out.replace(
    /href="[^"]*"([^>]*>Start (?:free trial|14-day free trial)[^<]*<\/a>)/gi,
    'href="/onboarding"$1'
  );
  out = out.replace(
    /href="[^"]*"([^>]*class="glow-btn"[^>]*>)/g,
    'href="/onboarding"$1'
  );

  return out;
}

function stripHoverEffects(tpl) {
  let out = tpl;
  out = out.replace(/\s+data-tilt="[^"]*"/gi, '');
  out = out.replace(/\s+style-hover="[^"]*"/gi, '');
  out = out.replace(/\s+data-reveal-stagger="[^"]*"/gi, '');
  out = out.replace(/\s+data-reveal="[^"]*"/gi, '');
  return out;
}

function replaceHomeHeroVideo(tpl) {
  const chromeRe =
    /<div[^>]*>\s*<x-import component-from-global-scope="ChromeWindow"[\s\S]*?<\/x-import>\s*<\/div>/;
  if (chromeRe.test(tpl)) {
    return tpl.replace(chromeRe, HOME_VIDEO_HTML);
  }
  return tpl;
}

function buildFeatureMediaSection(media) {
  const items = Array.isArray(media) ? media : [media];
  const frames = items
    .map((m) => {
      const inner =
        m.type === 'video'
          ? `<video autoplay muted loop playsinline controls${m.poster ? ` poster="${m.poster}"` : ''} aria-label="Barberium preview"><source src="${m.src}" type="video/mp4"></video>`
          : `<img src="${m.src}" alt="Barberium feature preview" loading="lazy">`;
      return `<div class="feature-media-frame">${inner}</div>`;
    })
    .join('');
  return `<section class="feature-media-section" data-barberium-media="1">
  <div class="feature-media-inner">${frames}</div>
</section>`;
}

function stepMediaFrame(m) {
  const inner =
    m.type === 'video'
      ? `<video autoplay muted loop playsinline controls${m.poster ? ` poster="${m.poster}"` : ''} aria-label="Barberium setup step"><source src="${m.src}" type="video/mp4"></video>`
      : `<img src="${m.src}" alt="Barberium setup step" loading="lazy">`;
  return `<div class="step-media" data-barberium-step-media="1">${inner}</div>`;
}

function injectInstructionStepMedia(tpl) {
  if (tpl.includes('data-barberium-step-media="1"')) return tpl;
  let out = tpl;
  for (let i = 0; i < INSTRUCTION_STEP_MEDIA.length; i++) {
    const n = i + 1;
    const media = INSTRUCTION_STEP_MEDIA[i];
    // Insert the media at the end of this step's text column (before the two closing </div>s).
    const re = new RegExp(
      `(<div class="step-row">[\\s\\S]*?>${n}</div>[\\s\\S]*?)(</div>\\s*</div>)`
    );
    out = out.replace(re, `$1${stepMediaFrame(media)}$2`);
  }
  return out;
}

function injectFeatureMedia(tpl, pageKey) {
  const media = FEATURE_MEDIA[pageKey];
  if (!media) return tpl;
  if (tpl.includes('data-barberium-media="1"')) return tpl;

  const section = buildFeatureMediaSection(media);

  // Place the media block right after the Hero section (second from top).
  const heroRe = /(<section[^>]*data-screen-label="Hero"[\s\S]*?<\/section>)/i;
  if (heroRe.test(tpl)) {
    return tpl.replace(heroRe, `$1\n${section}`);
  }

  // Fallback: before footer.
  const footerIdx = tpl.search(/<footer[\s>]/i);
  if (footerIdx < 0) return tpl;
  return tpl.slice(0, footerIdx) + section + tpl.slice(footerIdx);
}

function convertFaqToAccordion(tpl) {
  const faqGridRe =
    /<div([^>]*data-reveal-stagger[^>]*)? style="display:grid;grid-template-columns:repeat\(2,1fr\);gap:0 48px;">([\s\S]*?)<\/div>\s*(?=<\/div>\s*<\/section>|<\/section>)/g;

  return tpl.replace(faqGridRe, (match, _attrs, inner) => {
    if (!inner.includes('<h3') || !inner.includes('</p>')) return match;

    const items = inner.replace(
      /<div style="padding:24px 0;border-top:1px solid var\(--border\);">\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/div>/g,
      '<details class="faq-item"><summary>$1</summary><p>$2</p></details>'
    );

    if (items === inner) return match;
    return `<div class="faq-accordion">${items}</div>`;
  });
}

function transformFooter(tpl) {
  let out = tpl;

  out = out.replace(
    /<p style="font-size:14px;line-height:1\.6;max-width:280px;margin:0 0 10px;">Scheduling built for the chair\. Run tight, book full\.<\/p>/,
    PADDLE_FOOTER_NOTICE
  );

  // Remove the old white bottom bar that lived OUTSIDE the dark footer.
  const bottomBarRe =
    /<div style="position:relative;z-index:1;border-top:1px solid rgba\(255,255,255,0\.1\);">\s*<div style="max-width:1200px;margin:0 auto;padding:20px 32px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;font-size:13px;">\s*<span>© 2026 Barberium\. All rights reserved\.<\/span>\s*<span>Made for the chair\.<\/span>\s*<\/div>\s*<\/div>/;
  out = out.replace(bottomBarRe, '');

  // Move the copyright + Paddle billing line INSIDE the dark footer (before </footer>).
  if (!out.includes('barberium-footer-bottom')) {
    out = out.replace(
      /<\/footer>/,
      `${FOOTER_BOTTOM_ROW.replace('<div ', '<div data-barberium-footer-bottom="1" ')}</footer>`
    );
  }

  return out;
}

const IG_DM_HREF = 'https://ig.me/m/barberium.app';
const igDmBtn = (marker) =>
  `<a href="${IG_DM_HREF}" class="ig-dm-cta" data-barberium-ig-cta="${marker}" target="_blank" rel="noopener noreferrer" style="font-weight:600;font-size:16px;background:#fff;color:var(--ink);padding:14px 26px;border-radius:12px;display:inline-block;border:1.5px solid #fff;text-decoration:none;">Message me on Instagram</a>`;

function injectHomeInstagramCta(tpl) {
  let out = tpl;

  // Hero primary CTA — place IG button beside trial
  if (!out.includes('data-barberium-ig-cta="hero"')) {
    const heroCtaRe =
      /<div style="display:flex;flex-direction:column;align-items:center;gap:14px;margin-bottom:48px;">\s*(<a href="\/onboarding" class="glow-btn"[^>]*>[^<]*<\/a>)\s*<\/div>/;
    if (heroCtaRe.test(out)) {
      out = out.replace(
        heroCtaRe,
        `<div class="hero-cta-row" data-barberium-ig-hero="1" style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px;margin-bottom:48px;">$1${igDmBtn('hero')}</div>`
      );
    } else {
      console.warn('transform-static-pages: home hero CTA block not found for Instagram button');
    }
  }

  // Bottom CTA — secondary path next to "Try FREE now"
  if (!out.includes('data-barberium-ig-cta="bottom"')) {
    const bottomCtaRe =
      /(<a href="\/onboarding" class="glow-btn"[^>]*>Try FREE now<\/a>)/;
    if (bottomCtaRe.test(out)) {
      out = out.replace(
        bottomCtaRe,
        `<div class="hero-cta-row" data-barberium-ig-bottom="1" style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px;">$1${igDmBtn('bottom')}</div>`
      );
    }
  }

  return out;
}

function injectPaddlePricingNote(tpl, pageKey) {
  if (pageKey !== 'pricing') return tpl;
  if (tpl.includes('data-barberium-paddle-note')) return tpl;

  const note =
    '<p data-barberium-paddle-note="1" style="font-size:14px;color:var(--text-dim);text-align:center;margin-top:16px;">14 days free, then $100/month. Applicable sales tax may apply at checkout. Billed securely through <strong>Paddle.com</strong>, the Merchant of Record.</p>';

  return tpl.replace(
    /(<a[^>]*class="glow-btn"[^>]*>Start 14-day free trial[^<]*<\/a>)/,
    `$1${note}`
  );
}

const HOME_PROOF_RUNTIME = `<script id="barberium-home-proof-runtime">
(function(){
  var MAP=${JSON.stringify(HOME_MEDIA_SLOTS)};
  function el(media){
    if(media.type==='video'){
      var v=document.createElement('video');
      v.className='proof-video';
      v.src=media.src;
      v.autoplay=true;v.muted=true;v.loop=true;v.playsInline=true;
      v.setAttribute('playsinline','');
      v.preload='metadata';
      if(media.poster)v.poster=media.poster;
      v.setAttribute('aria-label','Barberium feature preview');
      return v;
    }
    var img=document.createElement('img');
    img.className='proof-image';
    img.src=media.src;
    img.alt='Barberium feature preview';
    img.loading='lazy';
    return img;
  }
  function wireSlots(){
    document.querySelectorAll('image-slot[id]').forEach(function(slot){
      var media=MAP[slot.id];
      if(!media)return;
      var node=el(media);
      slot.replaceWith(node);
      if(node.tagName==='VIDEO')node.play().catch(function(){});
    });
    document.querySelectorAll('.glow-media video, .hero-video video, .hero-media-wrap video').forEach(function(v){
      if(!v.getAttribute('src')){
        var s=v.querySelector('source');
        if(s&&s.src)v.src=s.getAttribute('src');
      }
      v.play().catch(function(){});
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wireSlots);
  else wireSlots();
  window.addEventListener('load',wireSlots);
})();
</script>`;

function injectHomeProofAssets(tpl) {
  if (tpl.includes('barberium-home-proof-runtime')) return tpl;
  let out = tpl;
  if (!out.includes('/proof.js')) {
    out = out.replace('</head>', '<link rel="stylesheet" href="/proof.css"><script src="/proof.js" defer></script></head>');
  }
  const bodyEnd = out.lastIndexOf('</body>');
  if (bodyEnd >= 0) {
    out = out.slice(0, bodyEnd) + HOME_PROOF_RUNTIME + out.slice(bodyEnd);
  }
  return out;
}

function injectSharedAssets(tpl) {
  let out = tpl;
  if (out.includes(TRANSFORM_MARKER)) {
    out = out.replace(/<!-- barberium-transform:v1 -->[\s\S]*?<\/style>/, SHARED_CSS.trim());
  } else {
    const headEnd = out.indexOf('</head>');
    if (headEnd >= 0) {
      out = out.slice(0, headEnd) + SHARED_CSS + out.slice(headEnd);
    }
  }
  return out;
}

function transformTemplate(tpl, pageKey) {
  let out = tpl;

  if (pageKey === 'home') {
    out = replaceHomeHeroVideo(out);
    out = wireHomeMediaSlots(out);
    out = injectHomeProofAssets(out);
    out = injectHomeInstagramCta(out);
  }

  if (pageKey === 'pricing') {
    out = wirePricingMediaSlots(out);
  }

  if (pageKey === 'instruction') {
    out = injectInstructionStepMedia(out);
  }

  out = rewriteLinks(out);
  out = stripHoverEffects(out);
  out = transformFooter(out);
  out = convertFaqToAccordion(out);
  out = injectSharedAssets(out);
  out = injectFeatureMedia(out, pageKey);
  out = injectPaddlePricingNote(out, pageKey);
  out = normalizeVideoBooleans(out);

  return out;
}

function transformLoadingShell(html) {
  let out = html;

  const thumbRe = /<div id="__bundler_thumbnail">[\s\S]*?<\/div>/;
  out = out.replace(
    thumbRe,
    `<div id="__bundler_thumbnail" style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#FFFFFF;z-index:9999;">${LOADING_ICON}</div>`
  );

  out = out.replace(
    /<div id="__bundler_loading">[^<]*<\/div>/,
    '<div id="__bundler_loading" style="display:none"></div>'
  );

  out = out.replace(
    /#__bundler_loading \{ position: fixed; bottom: 20px;[\s\S]*?z-index: 10000; \}/,
    '#__bundler_loading { display: none; }'
  );

  out = out.replace(
    /#__bundler_thumbnail svg \{ width: 100%; height: 100%; object-fit: contain; \}/,
    '#__bundler_thumbnail svg, #__bundler_thumbnail img { width: min(56vw, 300px); height: auto; object-fit: contain; }'
  );

  return out;
}

function patchLoaderForExternalAssets(html) {
  if (html.includes('entry.url')) return html;

  const oldBlock = `      const entry = manifest[uuid];
      try {
        const binaryStr = atob(entry.data);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);

        let finalBytes = bytes;
        if (entry.compressed) {
          if (typeof DecompressionStream !== 'undefined') {
            const ds = new DecompressionStream('gzip');
            const writer = ds.writable.getWriter();
            const reader = ds.readable.getReader();
            writer.write(bytes);
            writer.close();
            const chunks = [];
            let totalLen = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              chunks.push(value);
              totalLen += value.length;
            }
            finalBytes = new Uint8Array(totalLen);
            let offset = 0;
            for (const chunk of chunks) { finalBytes.set(chunk, offset); offset += chunk.length; }
          } else {
            console.warn('DecompressionStream not available, asset ' + uuid + ' may not render');
          }
        }`;

  const newBlock = `      const entry = manifest[uuid];
      try {
        let finalBytes;
        if (entry.url) {
          const resp = await fetch(entry.url);
          if (!resp.ok) throw new Error('fetch ' + entry.url + ' -> ' + resp.status);
          finalBytes = new Uint8Array(await resp.arrayBuffer());
        } else {
          const binaryStr = atob(entry.data);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
          finalBytes = bytes;
          if (entry.compressed) {
            if (typeof DecompressionStream !== 'undefined') {
              const ds = new DecompressionStream('gzip');
              const writer = ds.writable.getWriter();
              const reader = ds.readable.getReader();
              writer.write(bytes);
              writer.close();
              const chunks = [];
              let totalLen = 0;
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                chunks.push(value);
                totalLen += value.length;
              }
              finalBytes = new Uint8Array(totalLen);
              let offset = 0;
              for (const chunk of chunks) { finalBytes.set(chunk, offset); offset += chunk.length; }
            } else {
              console.warn('DecompressionStream not available, asset ' + uuid + ' may not render');
            }
          }
        }`;

  if (!html.includes(oldBlock)) {
    console.warn('transform-static-pages: loader block not found, skipping loader patch');
    return html;
  }
  return html.replace(oldBlock, newBlock);
}

// Externalized fonts carry a `url` and no `data`, so the inline-font branch
// built `data:font/woff2;base64,undefined` and every @font-face failed with
// ERR_INVALID_URL. Point @font-face straight at the file instead — it is
// same-origin, so the browser also downloads only the subsets the page uses.
function patchLoaderForExternalFonts(html) {
  if (html.includes('if (entry.url && FONT_MIME.test(entry.mime)')) return html;

  // Pages carry a mix of LF and CRLF, so match the anchor loosely and reuse
  // whatever line ending and indentation the file already has.
  const anchor = /(const entry = manifest\[uuid\];\r?\n[ \t]*try \{)(\r?\n)([ \t]*)(let finalBytes;)/;
  if (!anchor.test(html)) {
    console.warn('transform-static-pages: font loader block not found, skipping font patch');
    return html;
  }

  return html.replace(anchor, (_match, head, eol, indent, tail) =>
    [
      head,
      `${eol}${indent}if (entry.url && FONT_MIME.test(entry.mime) && MIME_TOKEN.test(entry.mime)) {`,
      `${eol}${indent}  blobUrls[uuid] = entry.url;`,
      `${eol}${indent}  return;`,
      `${eol}${indent}}`,
      `${eol}${indent}${tail}`,
    ].join('')
  );
}

function reembedScriptBlock(html, type, newContent) {
  const block = extractScriptBlock(html, type);
  if (!block) return html;
  let serialized = newContent;
  if (type === '__bundler/template') {
    serialized = JSON.stringify(newContent).replace(/<\//g, '<\\/');
  } else if (typeof newContent !== 'string') {
    serialized = JSON.stringify(newContent);
  }
  return html.slice(0, block.start) + block.tag + serialized + '</script>' + html.slice(block.end);
}

function pageKeyFromRel(rel) {
  return rel.replace(/\/index\.html$/, '');
}

function processPage(rel) {
  const filePath = path.join(publicDir, rel);
  if (!fs.existsSync(filePath)) {
    console.warn(`transform-static-pages: skip missing ${rel}`);
    return;
  }

  const pageKey = pageKeyFromRel(rel);
  let html = fs.readFileSync(filePath, 'utf8');
  const beforeSize = html.length;

  const templateBlock = extractScriptBlock(html, '__bundler/template');
  const manifestBlock = extractScriptBlock(html, '__bundler/manifest');

  if (!templateBlock) {
    console.warn(`transform-static-pages: no template in ${rel}`);
    return;
  }

  let template = JSON.parse(templateBlock.content);
  template = transformTemplate(template, pageKey);
  html = reembedScriptBlock(html, '__bundler/template', template);

  if (manifestBlock) {
    let manifest = JSON.parse(manifestBlock.content);
    manifest = externalizeManifest(manifest);
    html = reembedScriptBlock(html, '__bundler/manifest', manifest);
  }

  html = transformLoadingShell(html);
  html = patchLoaderForExternalAssets(html);
  html = patchLoaderForExternalFonts(html);

  fs.writeFileSync(filePath, html, 'utf8');
  const afterSize = html.length;
  console.log(
    `transform-static-pages: ${rel} (${Math.round(beforeSize / 1024)}KB -> ${Math.round(afterSize / 1024)}KB)`
  );
}

function main() {
  console.log('transform-static-pages: processing', MARKETING_PAGES.length, 'pages');
  for (const rel of MARKETING_PAGES) {
    processPage(rel);
  }
  console.log(
    `transform-static-pages: externalized ${assetHashToUrl.size} unique assets to /_assets/`
  );
}

main();
