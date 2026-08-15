/**
 * Floating glass header — mobile menu toggle.
 */
(function () {
  var header = document.getElementById('site-header') || document.querySelector('.header');
  if (!header) return;

  var toggle = header.querySelector('.nav-toggle');
  var nav = header.querySelector('.static-nav');

  function closeMenu() {
    header.classList.remove('menu-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  if (toggle) {
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = header.classList.toggle('menu-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Close when a menu link is tapped.
  if (nav) {
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeMenu();
    });
  }

  // Close when tapping outside the header.
  document.addEventListener('click', function (e) {
    if (!header.contains(e.target)) closeMenu();
  });

  // Close on resize back to desktop.
  window.addEventListener('resize', function () {
    if (window.innerWidth > 760) closeMenu();
  });
})();
