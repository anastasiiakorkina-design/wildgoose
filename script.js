/* ==========================================================================
   Wild Goose Aberdeen — Digital Menu JavaScript
   Handles: section navigation, smooth transitions, scroll behaviour
   ========================================================================== */

(function () {
  'use strict';

  // --- Section Navigation ---
  const nav = document.getElementById('menuNav');
  const navButtons = nav.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('.menu-section');

  function switchSection(targetId) {
    // Hide all sections
    sections.forEach(function (section) {
      section.hidden = true;
    });

    // Show target
    var target = document.getElementById(targetId);
    if (target) {
      target.hidden = false;
    }

    // Update active nav
    navButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.section === targetId);
    });

    // Scroll to top of content smoothly
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  navButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchSection(btn.dataset.section);
    });
  });

  // --- Handle URL hash navigation ---
  function handleHash() {
    var hash = window.location.hash.replace('#', '');
    if (hash && document.getElementById(hash)) {
      switchSection(hash);
    }
  }

  window.addEventListener('hashchange', handleHash);
  if (window.location.hash) {
    handleHash();
  }

  // --- Sticky nav shadow on scroll ---
  var lastScrollY = 0;
  window.addEventListener('scroll', function () {
    var scrollY = window.scrollY;
    if (scrollY > 80) {
      nav.style.boxShadow = '0 2px 20px rgba(0,0,0,0.3)';
    } else {
      nav.style.boxShadow = 'none';
    }
    lastScrollY = scrollY;
  }, { passive: true });

})();
