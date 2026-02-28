/**
 * Anastasiia Korkina — Portfolio JavaScript
 *
 * Features:
 *  - Dark / light mode toggle (persists to localStorage)
 *  - Navbar scroll effect (add .scrolled class)
 *  - Animated mobile menu (hamburger toggle)
 *  - Scroll-reveal animation via IntersectionObserver
 *  - Active nav-link highlight on scroll
 *  - Smooth scroll with navbar offset
 */

(function () {
  'use strict';

  /* ============================================================
     CONSTANTS
  ============================================================ */
  const THEME_KEY  = 'ak-portfolio-theme';
  const NAV_OFFSET = 80; // px — extra space below navbar on anchor scroll

  /* ============================================================
     DOM REFERENCES
  ============================================================ */
  const html        = document.documentElement;
  const navbar      = document.getElementById('navbar');
  const themeToggle = document.getElementById('themeToggle');
  const hamburger   = document.getElementById('hamburger');
  const mobileMenu  = document.getElementById('mobileMenu');

  /* ============================================================
     1. THEME — Dark / Light Mode
  ============================================================ */
  function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    html.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }

  function toggleTheme() {
    const current = html.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  // Initialise theme without flash
  applyTheme(getPreferredTheme());

  if (themeToggle) {
    themeToggle.addEventListener('click', toggleTheme);
  }

  // Sync when another tab changes the preference
  window.addEventListener('storage', function (e) {
    if (e.key === THEME_KEY && e.newValue) {
      html.setAttribute('data-theme', e.newValue);
    }
  });

  /* ============================================================
     2. NAVBAR — Scroll effect
  ============================================================ */
  function onNavbarScroll() {
    if (!navbar) return;
    navbar.classList.toggle('scrolled', window.scrollY > 24);
  }

  window.addEventListener('scroll', onNavbarScroll, { passive: true });
  onNavbarScroll(); // run once on page load

  /* ============================================================
     3. MOBILE MENU — Hamburger toggle
  ============================================================ */
  function openMobileMenu() {
    if (!hamburger || !mobileMenu) return;
    hamburger.classList.add('open');
    hamburger.setAttribute('aria-expanded', 'true');
    mobileMenu.classList.add('open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeMobileMenu() {
    if (!hamburger || !mobileMenu) return;
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    mobileMenu.classList.remove('open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function toggleMobileMenu() {
    if (hamburger && hamburger.classList.contains('open')) {
      closeMobileMenu();
    } else {
      openMobileMenu();
    }
  }

  if (hamburger) {
    hamburger.addEventListener('click', toggleMobileMenu);
  }

  // Close menu when a mobile nav link is clicked
  if (mobileMenu) {
    mobileMenu.querySelectorAll('.mobile-nav-link').forEach(function (link) {
      link.addEventListener('click', closeMobileMenu);
    });
  }

  // Close menu when clicking outside
  document.addEventListener('click', function (e) {
    if (
      mobileMenu &&
      mobileMenu.classList.contains('open') &&
      !mobileMenu.contains(e.target) &&
      hamburger &&
      !hamburger.contains(e.target)
    ) {
      closeMobileMenu();
    }
  });

  // Close on Escape key
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMobileMenu();
  });

  /* ============================================================
     4. SMOOTH SCROLL — All #anchor links with navbar offset
  ============================================================ */
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      const targetId = this.getAttribute('href');
      if (!targetId || targetId === '#') return;

      const target = document.querySelector(targetId);
      if (!target) return;

      e.preventDefault();

      const navH      = navbar ? navbar.offsetHeight : 72;
      const targetTop = target.getBoundingClientRect().top + window.scrollY - navH - 8;

      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    });
  });

  /* ============================================================
     5. SCROLL REVEAL — IntersectionObserver
  ============================================================ */
  var revealEls = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window && revealEls.length) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target); // fire once
          }
        });
      },
      {
        threshold:  0.10,
        rootMargin: '0px 0px -36px 0px',
      }
    );

    revealEls.forEach(function (el) {
      revealObserver.observe(el);
    });
  } else {
    // Fallback: show all immediately (e.g. SSR, old browsers)
    revealEls.forEach(function (el) {
      el.classList.add('is-visible');
    });
  }

  /* ============================================================
     6. ACTIVE NAV LINK — Highlight on scroll
  ============================================================ */
  var sections  = document.querySelectorAll('section[id]');
  var navLinks  = document.querySelectorAll('.nav-link');

  if ('IntersectionObserver' in window && sections.length && navLinks.length) {
    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var id = entry.target.getAttribute('id');
            navLinks.forEach(function (link) {
              link.classList.toggle(
                'active',
                link.getAttribute('href') === '#' + id
              );
            });
          }
        });
      },
      { threshold: 0.45 }
    );

    sections.forEach(function (section) {
      sectionObserver.observe(section);
    });
  }

  /* ============================================================
     7. SKILL TAGS — Subtle lift on hover (CSS handles most of
        this, but we add touch feedback for mobile)
  ============================================================ */
  document.querySelectorAll('.skill-tag').forEach(function (tag) {
    tag.addEventListener('touchstart', function () {
      this.style.transform = 'translateY(-2px)';
    }, { passive: true });
    tag.addEventListener('touchend', function () {
      var el = this;
      setTimeout(function () { el.style.transform = ''; }, 300);
    }, { passive: true });
  });

  /* ============================================================
     8. PROJECT CARD — Keyboard focus shows overlay
  ============================================================ */
  document.querySelectorAll('.project-card').forEach(function (card) {
    var overlay = card.querySelector('.project-card__overlay');
    if (!overlay) return;

    card.addEventListener('focusin', function () {
      overlay.style.opacity = '1';
    });
    card.addEventListener('focusout', function () {
      overlay.style.opacity = '';
    });
  });

  /* ============================================================
     9. YEAR — Auto-update copyright year in footer
  ============================================================ */
  var yearEl = document.querySelector('.footer__copy');
  if (yearEl) {
    var currentYear = new Date().getFullYear();
    yearEl.textContent = yearEl.textContent.replace(/\d{4}/, currentYear);
  }

})();
