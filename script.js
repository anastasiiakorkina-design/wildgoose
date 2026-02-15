/* ==========================================================================
   Wild Goose Aberdeen — Digital Menu JavaScript
   Handles: section navigation, smooth transitions, scroll behaviour,
            basket, checkout & order flow
   ========================================================================== */

(function () {
  'use strict';

  // --- Section Navigation ---
  var nav = document.getElementById('menuNav');
  var navButtons = nav.querySelectorAll('.nav-link');
  var sections = document.querySelectorAll('.menu-section');

  function switchSection(targetId) {
    sections.forEach(function (section) {
      section.hidden = true;
    });

    var target = document.getElementById(targetId);
    if (target) {
      target.hidden = false;
    }

    navButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.section === targetId);
    });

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
  window.addEventListener('scroll', function () {
    if (window.scrollY > 80) {
      nav.style.boxShadow = '0 2px 20px rgba(0,0,0,0.3)';
    } else {
      nav.style.boxShadow = 'none';
    }
  }, { passive: true });

  // ========================================================================
  // BASKET / CART SYSTEM
  // ========================================================================

  var basket = []; // Array of { id, name, price, qty }

  // DOM elements
  var basketFab = document.getElementById('basketFab');
  var basketCount = document.getElementById('basketCount');
  var basketOverlay = document.getElementById('basketOverlay');
  var basketDrawer = document.getElementById('basketDrawer');
  var basketClose = document.getElementById('basketClose');
  var basketItems = document.getElementById('basketItems');
  var basketFooter = document.getElementById('basketFooter');
  var basketTotal = document.getElementById('basketTotal');
  var btnCheckout = document.getElementById('btnCheckout');

  var checkoutOverlay = document.getElementById('checkoutOverlay');
  var checkoutBack = document.getElementById('checkoutBack');
  var checkoutForm = document.getElementById('checkoutForm');
  var checkoutSummary = document.getElementById('checkoutSummary');

  var thankyouOverlay = document.getElementById('thankyouOverlay');
  var thankyouDetail = document.getElementById('thankyouDetail');
  var btnBackToMenu = document.getElementById('btnBackToMenu');

  // --- Inject "Add" buttons into menu items ---
  function injectAddButtons() {
    // Regular menu items
    var menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(function (item) {
      var nameEl = item.querySelector('.item-name');
      var priceEl = item.querySelector('.item-price');
      if (!nameEl || !priceEl) return;

      var name = nameEl.textContent.trim();
      var priceText = priceEl.textContent.trim();
      // For items with dual prices like "£6.50 / £24.00", use the first price
      var priceMatch = priceText.match(/£([\d.]+)/);
      if (!priceMatch) return;
      var price = parseFloat(priceMatch[1]);

      var btn = document.createElement('button');
      btn.className = 'btn-add-item';
      btn.textContent = '+';
      btn.setAttribute('aria-label', 'Add ' + name + ' to basket');
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        addToBasket(name, price);
        animateAddButton(btn);
      });

      item.querySelector('.item-header').appendChild(btn);
    });

    // Extra items (grid items)
    var extraItems = document.querySelectorAll('.extra-item');
    extraItems.forEach(function (item) {
      var spans = item.querySelectorAll('span');
      if (spans.length < 2) return;

      var name = spans[0].textContent.trim();
      var priceText = spans[1].textContent.trim();
      var priceMatch = priceText.match(/£([\d.]+)/);
      if (!priceMatch) return;
      var price = parseFloat(priceMatch[1]);

      var btn = document.createElement('button');
      btn.className = 'btn-add-item btn-add-extra';
      btn.textContent = '+';
      btn.setAttribute('aria-label', 'Add ' + name + ' to basket');
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        addToBasket(name, price);
        animateAddButton(btn);
      });

      item.appendChild(btn);
    });
  }

  function animateAddButton(btn) {
    btn.classList.add('added');
    btn.textContent = '\u2713';
    setTimeout(function () {
      btn.classList.remove('added');
      btn.textContent = '+';
    }, 600);
  }

  // --- Basket Logic ---
  function addToBasket(name, price) {
    var existing = null;
    for (var i = 0; i < basket.length; i++) {
      if (basket[i].name === name && basket[i].price === price) {
        existing = basket[i];
        break;
      }
    }

    if (existing) {
      existing.qty++;
    } else {
      basket.push({ name: name, price: price, qty: 1 });
    }

    updateBasketUI();
    pulseBasketFab();
  }

  function removeFromBasket(index) {
    basket.splice(index, 1);
    updateBasketUI();
    renderBasketDrawer();
  }

  function changeQty(index, delta) {
    basket[index].qty += delta;
    if (basket[index].qty <= 0) {
      basket.splice(index, 1);
    }
    updateBasketUI();
    renderBasketDrawer();
  }

  function getBasketTotal() {
    var total = 0;
    for (var i = 0; i < basket.length; i++) {
      total += basket[i].price * basket[i].qty;
    }
    return total;
  }

  function getBasketCount() {
    var count = 0;
    for (var i = 0; i < basket.length; i++) {
      count += basket[i].qty;
    }
    return count;
  }

  function updateBasketUI() {
    var count = getBasketCount();
    basketCount.textContent = count;
    basketFab.classList.toggle('has-items', count > 0);
  }

  function pulseBasketFab() {
    basketFab.classList.add('pulse');
    setTimeout(function () {
      basketFab.classList.remove('pulse');
    }, 400);
  }

  // --- Basket Drawer ---
  function openBasket() {
    renderBasketDrawer();
    basketOverlay.classList.add('active');
    basketDrawer.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeBasket() {
    basketOverlay.classList.remove('active');
    basketDrawer.classList.remove('open');
    document.body.style.overflow = '';
  }

  function renderBasketDrawer() {
    if (basket.length === 0) {
      basketItems.innerHTML = '<p class="basket-empty">Your basket is empty</p>';
      basketFooter.hidden = true;
      return;
    }

    basketFooter.hidden = false;
    var html = '';

    for (var i = 0; i < basket.length; i++) {
      var item = basket[i];
      html += '<div class="basket-row">' +
        '<div class="basket-row-info">' +
          '<span class="basket-row-name">' + escapeHtml(item.name) + '</span>' +
          '<span class="basket-row-price">\u00A3' + (item.price * item.qty).toFixed(2) + '</span>' +
        '</div>' +
        '<div class="basket-row-controls">' +
          '<button class="qty-btn" data-action="minus" data-index="' + i + '">−</button>' +
          '<span class="qty-value">' + item.qty + '</span>' +
          '<button class="qty-btn" data-action="plus" data-index="' + i + '">+</button>' +
          '<button class="qty-btn remove-btn" data-action="remove" data-index="' + i + '">&times;</button>' +
        '</div>' +
      '</div>';
    }

    basketItems.innerHTML = html;
    basketTotal.textContent = '\u00A3' + getBasketTotal().toFixed(2);

    // Attach event listeners
    var qtyBtns = basketItems.querySelectorAll('.qty-btn');
    qtyBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.dataset.index);
        var action = btn.dataset.action;
        if (action === 'plus') changeQty(idx, 1);
        else if (action === 'minus') changeQty(idx, -1);
        else if (action === 'remove') removeFromBasket(idx);
      });
    });
  }

  basketFab.addEventListener('click', openBasket);
  basketClose.addEventListener('click', closeBasket);
  basketOverlay.addEventListener('click', closeBasket);

  // --- Checkout ---
  btnCheckout.addEventListener('click', function () {
    closeBasket();
    openCheckout();
  });

  function openCheckout() {
    renderCheckoutSummary();
    checkoutOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
    // Animate in
    setTimeout(function () {
      checkoutOverlay.classList.add('active');
    }, 10);
  }

  function closeCheckout() {
    checkoutOverlay.classList.remove('active');
    setTimeout(function () {
      checkoutOverlay.hidden = true;
      document.body.style.overflow = '';
    }, 300);
  }

  function renderCheckoutSummary() {
    var html = '<div class="checkout-items">';
    for (var i = 0; i < basket.length; i++) {
      var item = basket[i];
      html += '<div class="checkout-row">' +
        '<span>' + escapeHtml(item.name) + ' &times; ' + item.qty + '</span>' +
        '<span>\u00A3' + (item.price * item.qty).toFixed(2) + '</span>' +
      '</div>';
    }
    html += '</div>';
    html += '<div class="checkout-total">' +
      '<strong>Total</strong>' +
      '<strong>\u00A3' + getBasketTotal().toFixed(2) + '</strong>' +
    '</div>';
    checkoutSummary.innerHTML = html;
  }

  checkoutBack.addEventListener('click', function () {
    closeCheckout();
    setTimeout(openBasket, 350);
  });

  checkoutForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = document.getElementById('customerName').value.trim();
    var table = document.getElementById('tableNumber').value.trim();

    closeCheckout();

    // Show thank you
    thankyouDetail.textContent = name + ', your order for Table ' + table +
      ' (\u00A3' + getBasketTotal().toFixed(2) + ') will be with you shortly.';

    setTimeout(function () {
      thankyouOverlay.hidden = false;
      setTimeout(function () {
        thankyouOverlay.classList.add('active');
      }, 10);
    }, 350);

    // Clear basket
    basket = [];
    updateBasketUI();
    checkoutForm.reset();
  });

  // --- Thank You ---
  btnBackToMenu.addEventListener('click', function () {
    thankyouOverlay.classList.remove('active');
    setTimeout(function () {
      thankyouOverlay.hidden = true;
      document.body.style.overflow = '';
    }, 300);
  });

  // --- Utility ---
  function escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  // --- Init ---
  injectAddButtons();

})();
