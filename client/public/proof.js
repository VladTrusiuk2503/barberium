/**
 * The DesignCanvas runtime re-renders these pages through React shortly after
 * this script runs, throwing away every node we wired up. Initializers passed
 * to registerProofInit are re-run whenever the DOM changes so they can latch
 * onto the replacement nodes; each one flags the elements it has already
 * handled, so repeat calls are no-ops.
 */
var registerProofInit = (function () {
  var callbacks = [];
  var scheduled = false;

  function runAll() {
    scheduled = false;
    callbacks.forEach(function (fn) {
      try {
        fn();
      } catch (err) {
        console.error('[proof] init failed:', err);
      }
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(runAll, 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', schedule);
  }
  window.addEventListener('load', schedule);

  if ('MutationObserver' in window) {
    var observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    // React mounts once, early. Stop watching afterwards so the video player's
    // own timer updates don't keep waking us for the life of the page.
    setTimeout(function () {
      observer.disconnect();
    }, 15000);
  }

  return function registerProofInit(fn) {
    callbacks.push(fn);
    schedule();
  };
})();

/**
 * Barberium ROI calculator — financial proof (user's own numbers).
 * Barberium fixed at $100/mo; optional extra locations at $50/mo each.
 * Booksy reference: $29.99 + $20 per additional barber (public pricing).
 */
(function () {
  const BARBERIUM_BASE = 100;
  const BARBERIUM_EXTRA_LOCATION = 50;
  const BOOKSY_BASE = 29.99;
  const BOOKSY_PER_BARBER = 20;

  function formatMoney(n) {
    if (!isFinite(n) || n < 0) return '$0';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function initCalculator(root) {
    if (!root || root.dataset.roiReady) return;
    root.dataset.roiReady = '1';

    const baseSub = root.querySelector('[data-roi="base-sub"]');
    const sms = root.querySelector('[data-roi="sms"]');
    const seats = root.querySelector('[data-roi="seats"]');
    const extraLocs = root.querySelector('[data-roi="extra-locs"]');
    const teamSize = root.querySelector('[data-roi="team-size"]');
    const outCurrent = root.querySelector('[data-roi-out="current"]');
    const outBooksy = root.querySelector('[data-roi-out="booksy"]');
    const outBarberium = root.querySelector('[data-roi-out="barberium"]');
    const outSavings = root.querySelector('[data-roi-out="savings"]');
    const savingsRow = root.querySelector('[data-roi-row="savings"]');
    const booksyRow = root.querySelector('[data-roi-row="booksy"]');

    function recalc() {
      const base = parseFloat(baseSub?.value) || 0;
      const smsVal = parseFloat(sms?.value) || 0;
      const seatsVal = parseFloat(seats?.value) || 0;
      const locs = Math.max(0, parseInt(extraLocs?.value, 10) || 0);
      const barbers = Math.max(1, parseInt(teamSize?.value, 10) || 1);

      const current = base + smsVal + seatsVal;
      const booksyEquiv = BOOKSY_BASE + Math.max(0, barbers - 1) * BOOKSY_PER_BARBER;
      const barberium = BARBERIUM_BASE + locs * BARBERIUM_EXTRA_LOCATION;
      const savings = current - barberium;

      if (outCurrent) outCurrent.textContent = formatMoney(current);
      if (outBooksy) outBooksy.textContent = formatMoney(booksyEquiv) + '/mo';
      if (booksyRow) booksyRow.hidden = false;
      if (outBarberium) outBarberium.textContent = formatMoney(barberium) + '/mo';
      if (outSavings) {
        if (savings > 0) {
          outSavings.textContent = formatMoney(savings) + '/mo';
          if (savingsRow) {
            savingsRow.hidden = false;
            savingsRow.classList.add('roi-savings');
          }
        } else if (savings < 0) {
          outSavings.textContent = formatMoney(-savings) + '/mo more';
          if (savingsRow) {
            savingsRow.hidden = false;
            savingsRow.classList.remove('roi-savings');
          }
        } else {
          if (savingsRow) savingsRow.hidden = true;
        }
      }
    }

    [baseSub, sms, seats, extraLocs, teamSize].forEach((el) => {
      if (el) {
        el.addEventListener('input', recalc);
        el.addEventListener('change', recalc);
      }
    });
    recalc();
  }

  registerProofInit(function () {
    document.querySelectorAll('[data-roi-calculator]').forEach(initCalculator);
  });
})();

/**
 * Proof media — lazy-load demo videos, play only in viewport (saves bandwidth + avoids glitches).
 */
(function () {
  /**
   * React renders `muted`/`loop` written without a value as falsy and drops
   * them, and a video that is not muted is never allowed to autoplay. Restore
   * the flags on the live elements and kick playback off once per element.
   */
  function initAutoplayVideos() {
    document.querySelectorAll('video[autoplay]').forEach(function (video) {
      if (video.dataset.autoplayReady) return;
      video.dataset.autoplayReady = '1';

      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');

      var playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {});
      }
    });
  }

  function initLazyProofVideos() {
    var videos = Array.prototype.filter.call(
      document.querySelectorAll('video.proof-video[data-lazy][data-src]'),
      function (video) {
        if (video.dataset.lazyReady) return false;
        video.dataset.lazyReady = '1';
        return true;
      }
    );
    if (!videos.length) return;

    if (!('IntersectionObserver' in window)) {
      videos.forEach(function (video) {
        video.src = video.dataset.src;
        video.load();
        video.play().catch(function () {});
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var video = entry.target;
          if (entry.isIntersecting) {
            if (!video.getAttribute('src')) {
              video.src = video.dataset.src;
              video.load();
            }
            var playPromise = video.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(function () {});
            }
          } else {
            video.pause();
          }
        });
      },
      { rootMargin: '80px', threshold: 0.2 }
    );

    videos.forEach(function (video) {
      observer.observe(video);
    });
  }

  function initHeroVideo() {
    /* Hero product demo — custom-built player (no native browser controls). */
    var player = document.querySelector('.hero-player[data-hero-player]');
    if (!player || player.dataset.hpReady) return;
    var video = player.querySelector('.hero-video-el');
    if (!video || typeof video.play !== 'function') return;
    player.dataset.hpReady = '1';

    var big = player.querySelector('.hp-bigplay');
    var toggle = player.querySelector('.hp-toggle');
    var cur = player.querySelector('.hp-cur');
    var dur = player.querySelector('.hp-dur');
    var seek = player.querySelector('.hp-seek');
    var fill = player.querySelector('.hp-seek__fill');
    var thumb = player.querySelector('.hp-seek__thumb');
    var fsBtn = player.querySelector('.hp-fs');

    function fmt(t) {
      if (!isFinite(t) || t < 0) t = 0;
      var m = Math.floor(t / 60);
      var s = Math.floor(t % 60);
      return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function reflectPlay() {
      var playing = !video.paused && !video.ended;
      player.classList.toggle('is-playing', playing);
      player.classList.toggle('is-paused', !playing);
    }

    function togglePlay() {
      if (video.paused) {
        video.play().catch(function () {});
      } else {
        video.pause();
      }
    }

    function setProgress() {
      var d = video.duration || 0;
      var pct = d ? (video.currentTime / d) * 100 : 0;
      if (fill) fill.style.width = pct + '%';
      if (thumb) thumb.style.left = pct + '%';
      if (cur) cur.textContent = fmt(video.currentTime);
      if (seek) seek.setAttribute('aria-valuenow', String(Math.round(pct)));
    }

    video.setAttribute('playsinline', '');
    video.muted = true;
    video.setAttribute('muted', '');
    video.loop = true;

    video.addEventListener('play', reflectPlay);
    video.addEventListener('pause', reflectPlay);
    video.addEventListener('ended', reflectPlay);
    video.addEventListener('timeupdate', setProgress);
    video.addEventListener('loadedmetadata', function () {
      if (dur) dur.textContent = fmt(video.duration);
    });
    if (video.readyState >= 1 && dur) dur.textContent = fmt(video.duration);

    if (big) big.addEventListener('click', togglePlay);
    if (toggle) toggle.addEventListener('click', togglePlay);
    video.addEventListener('click', togglePlay);

    if (fsBtn) {
      fsBtn.addEventListener('click', function () {
        var d = document;
        var fsEl = d.fullscreenElement || d.webkitFullscreenElement;
        if (fsEl) {
          (d.exitFullscreen || d.webkitExitFullscreen || function () {}).call(d);
        } else if (player.requestFullscreen) {
          player.requestFullscreen();
        } else if (player.webkitRequestFullscreen) {
          player.webkitRequestFullscreen();
        } else if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }
      });
    }

    if (seek) {
      var scrubbing = false;
      var seekToClientX = function (clientX) {
        var r = seek.getBoundingClientRect();
        var ratio = r.width ? (clientX - r.left) / r.width : 0;
        ratio = Math.max(0, Math.min(1, ratio));
        var d = video.duration || 0;
        if (d) {
          video.currentTime = ratio * d;
          setProgress();
        }
      };
      seek.addEventListener('pointerdown', function (e) {
        scrubbing = true;
        player.classList.add('is-scrubbing');
        try {
          seek.setPointerCapture(e.pointerId);
        } catch (err) {}
        seekToClientX(e.clientX);
      });
      seek.addEventListener('pointermove', function (e) {
        if (scrubbing) seekToClientX(e.clientX);
      });
      var stopScrub = function () {
        scrubbing = false;
        player.classList.remove('is-scrubbing');
      };
      seek.addEventListener('pointerup', stopScrub);
      seek.addEventListener('pointercancel', stopScrub);
      seek.addEventListener('keydown', function (e) {
        var d = video.duration || 0;
        if (e.key === 'ArrowRight') {
          if (d) video.currentTime = Math.min(d, video.currentTime + 5);
          e.preventDefault();
        } else if (e.key === 'ArrowLeft') {
          if (d) video.currentTime = Math.max(0, video.currentTime - 5);
          e.preventDefault();
        } else if (e.key === ' ' || e.key === 'Enter') {
          togglePlay();
          e.preventDefault();
        }
      });
    }

    reflectPlay();
    setProgress();

    var playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(function () {
        reflectPlay();
      });
    }
  }

  function initWhyOmniTabs() {
    var section = document.getElementById('section-why');
    if (!section || section.dataset.omniReady) return;

    var tabs = section.querySelectorAll('.why-omni__tab');
    var images = section.querySelectorAll('.why-omni__media .why-omni__image');
    if (!tabs.length || !images.length) return;
    section.dataset.omniReady = '1';

    var index = 0;
    var interval = null;
    var transitioning = false;
    var ROTATE_MS = 8000;
    var FADE_MS = 300;

    function playVideo(el) {
      if (el && el.tagName === 'VIDEO') {
        el.play().catch(function () {});
      }
    }

    function pauseVideo(el) {
      if (el && el.tagName === 'VIDEO') {
        el.pause();
      }
    }

    function activate(i, instant) {
      if (transitioning && !instant) return;
      i = ((i % tabs.length) + tabs.length) % tabs.length;

      function apply() {
        tabs.forEach(function (tab, ti) {
          var active = ti === i;
          tab.classList.toggle('is-active', active);
          tab.setAttribute('aria-expanded', active ? 'true' : 'false');
        });

        images.forEach(function (img, ii) {
          var active = ii === i;
          img.classList.toggle('is-active', active);
          img.style.opacity = active ? '1' : '0';
          if (active) playVideo(img);
          else pauseVideo(img);
        });

        index = i;
        transitioning = false;
      }

      if (instant) {
        transitioning = false;
        apply();
        return;
      }

      transitioning = true;
      images.forEach(function (img) {
        img.style.opacity = '0';
      });
      setTimeout(apply, FADE_MS);
    }

    function deactivateAll() {
      tabs.forEach(function (tab) {
        tab.classList.remove('is-active');
        tab.setAttribute('aria-expanded', 'false');
      });
      images.forEach(function (img) {
        img.classList.remove('is-active');
        img.style.opacity = '0';
        pauseVideo(img);
      });
    }

    function startLoop() {
      if (interval) return;
      interval = setInterval(function () {
        activate(index + 1);
      }, ROTATE_MS);
    }

    function stopLoop() {
      clearInterval(interval);
      interval = null;
    }

    function restartLoop(i) {
      stopLoop();
      activate(i);
      startLoop();
    }

    images.forEach(function (img) {
      img.style.opacity = '0';
    });
    activate(0, true);

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        if (!transitioning) restartLoop(i);
      });
    });

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              startLoop();
              activate(index, true);
            } else {
              stopLoop();
              deactivateAll();
            }
          });
        },
        { threshold: 0 }
      );
      observer.observe(section);
    } else {
      startLoop();
    }
  }

  registerProofInit(function () {
    initHeroVideo();
    initAutoplayVideos();
    initLazyProofVideos();
    initWhyOmniTabs();
  });
})();

/**
 * Proof lightbox — click proof-image / proof-video to view enlarged.
 */
(function () {
  var lightbox = null;
  var backdrop = null;
  var mediaSlot = null;
  var captionEl = null;
  var closeBtn = null;
  var scrollbarCompensation = '';
  var scrollLockY = 0;

  function lockScroll() {
    scrollLockY = window.scrollY || document.documentElement.scrollTop || 0;
    scrollbarCompensation = document.body.style.paddingRight;
    var scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = scrollbarWidth + 'px';
    }
    document.body.style.position = 'fixed';
    document.body.style.top = '-' + scrollLockY + 'px';
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.documentElement.classList.add('proof-lightbox-open');
    document.body.classList.add('proof-lightbox-open');
  }

  function unlockScroll() {
    var y = scrollLockY;
    document.documentElement.classList.remove('proof-lightbox-open');
    document.body.classList.remove('proof-lightbox-open');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    document.body.style.paddingRight = scrollbarCompensation;
    window.scrollTo(0, y);
  }

  function onKeydown(e) {
    if (e.key === 'Escape') close();
  }

  function close() {
    if (!lightbox || lightbox.hidden) return;

    var video = mediaSlot.querySelector('video');
    if (video) video.pause();
    mediaSlot.innerHTML = '';

    lightbox.hidden = true;
    if (document.activeElement === closeBtn) {
      closeBtn.blur();
    }
    unlockScroll();
    document.removeEventListener('keydown', onKeydown);
  }

  function ensureLightbox() {
    if (lightbox) return;

    lightbox = document.createElement('div');
    lightbox.className = 'proof-lightbox';
    lightbox.hidden = true;
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Enlarged preview');

    backdrop = document.createElement('div');
    backdrop.className = 'proof-lightbox__backdrop';

    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'proof-lightbox__close';
    closeBtn.setAttribute('aria-label', 'Close preview');
    closeBtn.innerHTML = '&times;';

    var panel = document.createElement('div');
    panel.className = 'proof-lightbox__panel';

    mediaSlot = document.createElement('div');
    mediaSlot.className = 'proof-lightbox__media';

    captionEl = document.createElement('p');
    captionEl.className = 'proof-lightbox__caption';
    captionEl.hidden = true;

    panel.appendChild(mediaSlot);
    panel.appendChild(captionEl);
    lightbox.appendChild(backdrop);
    lightbox.appendChild(closeBtn);
    lightbox.appendChild(panel);
    document.body.appendChild(lightbox);

    backdrop.addEventListener('click', close);
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      close();
    });
  }

  function openFrom(el) {
    ensureLightbox();

    var caption = el.getAttribute('aria-label') || el.getAttribute('alt') || '';
    mediaSlot.innerHTML = '';

    if (el.tagName === 'IMG') {
      var img = document.createElement('img');
      img.src = el.currentSrc || el.src;
      img.alt = el.alt || '';
      mediaSlot.appendChild(img);
    } else if (el.tagName === 'VIDEO') {
      var video = document.createElement('video');
      video.src = el.getAttribute('src') || el.dataset.src || '';
      video.controls = true;
      video.loop = el.loop;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      mediaSlot.appendChild(video);
      video.play().catch(function () {});
    } else {
      return;
    }

    if (caption) {
      captionEl.textContent = caption;
      captionEl.hidden = false;
      lightbox.setAttribute('aria-label', caption);
    } else {
      captionEl.hidden = true;
      lightbox.setAttribute('aria-label', 'Enlarged preview');
    }

    lightbox.hidden = false;
    lockScroll();
    document.addEventListener('keydown', onKeydown);
  }

  function initProofLightbox() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('img.proof-image, video.proof-video');
      if (!el) return;
      /* The hero demo plays inline with its own native controls — clicking it
         must drive those controls, never pop a lightbox. */
      if (el.closest('.hero-video')) return;
      e.preventDefault();
      openFrom(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProofLightbox);
  } else {
    initProofLightbox();
  }
})();
