/* EJ Surgical Solutions | Care Cupboard
   Vanilla JS single-page store with hash routing & localStorage cart */
(function () {
  'use strict';

  const STORE = {
    brand: 'EJ Surgical Solutions',
    legalName: 'EJ Surgical Solutions (Pty) Ltd',
    shopName: 'Care Cupboard',
    baseUrl: 'https://lylejamane-alt.github.io/care-cupboard-gemini-preview/',
    email: 'orders@ejsurgicalsolutions.co.za',
    whatsappNumber: '27817361219',
    whatsappDisplay: '081 736 1219',
    telephoneSchema: '+27-81-736-1219',
    eft: {
      accountName: 'EJ SURGICAL SOLUTIONS (PTY) LTD',
      bank: 'Capitec Business',
      accountNumber: '1055952179',
      branchCode: '450105'
    }
  };

  const PAYMENT_METHODS = {
    eft: {
      id: 'eft',
      label: 'Pay by EFT',
      badge: 'Default',
      desc: 'Transfer directly to our Capitec Business account using your order number as reference.',
      cardLinkNote: ''
    },
    yoco: {
      id: 'yoco',
      label: 'Pay by card with Yoco',
      badge: 'Card link',
      desc: 'Pay by Visa or Mastercard via Yoco.',
      cardLinkNote: 'Secure card payment link will be sent by email/WhatsApp when we confirm your order.'
    },
    payfast: {
      id: 'payfast',
      label: 'PayFast (card, instant EFT)',
      badge: 'Payment link',
      desc: 'Pay by card or Instant EFT via PayFast.',
      cardLinkNote: 'Secure card payment link will be sent by email/WhatsApp when we confirm your order.'
    }
  };

  const CART_KEY = 'cc_cart_v2';
  const LEGACY_CART_KEY = 'cc_cart';
  const LAST_ORDER_KEY = 'cc_last';
  const DELIVERY_FEE = 99;
  const FREE_DELIVERY_MIN = 750;

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const drawerEl = $('cart-drawer');
  const drawerBackdrop = $('drawer-backdrop');
  const drawerBody = $('drawer-body');
  const drawerFooter = $('drawer-footer');
  const drawerCount = $('drawer-count');
  const openDrawerBtn = $('open-drawer');
  const closeDrawerBtn = $('close-drawer');
  const mobileBar = $('mobile-cart-bar');
  const mbarMeta = $('mbar-meta');
  const mbarTotal = $('mbar-total');
  const mbarOpen = $('mbar-open');
  const toastEl = $('toast');
  const badgeEl = $('cc');

  let currentRoute = '';
  let shopState = { category: '', query: '', sort: 'featured' };
  let toastTimer = null;
  let drawerIsOpen = false;
  let lastFocusedBeforeDrawer = null;

  /* ---------- Utilities ---------- */

  function R(amount) {
    return 'R' + Number(amount || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function byId(id) {
    return PRODUCTS.find((p) => p.id === id) || null;
  }

  function hasOptions(product) {
    return Boolean(
      product &&
      product.options &&
      Array.isArray(product.options.values) &&
      product.options.values.length > 0
    );
  }

  function cartKey(id, opt) {
    return opt ? `${id}::${opt}` : id;
  }

  function stripHtml(html) {
    return String(html || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#x27;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ---------- Structured Data (JSON-LD) ---------- */

  function buildHomeJsonLd() {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${STORE.baseUrl}#organization`,
          name: STORE.brand,
          legalName: STORE.legalName,
          url: STORE.baseUrl,
          logo: `${STORE.baseUrl}icon.svg`,
          email: STORE.email,
          telephone: STORE.telephoneSchema,
          address: {
            '@type': 'PostalAddress',
            addressLocality: 'George',
            addressRegion: 'Western Cape',
            postalCode: '6529',
            addressCountry: 'ZA'
          },
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            telephone: STORE.telephoneSchema,
            email: STORE.email,
            areaServed: 'ZA',
            availableLanguage: ['en']
          }
        },
        {
          '@type': 'WebSite',
          '@id': `${STORE.baseUrl}#website`,
          name: `${STORE.brand} | ${STORE.shopName}`,
          url: STORE.baseUrl,
          inLanguage: 'en-ZA',
          publisher: {
            '@id': `${STORE.baseUrl}#organization`
          }
        }
      ]
    };
  }

  function buildProductJsonLd(p) {
    if (!p) return null;
    const productUrl = `${STORE.baseUrl}#/product/${encodeURIComponent(p.id)}`;
    const imageUrl = `${STORE.baseUrl}${String(p.img || '').replace(/^\/+/, '')}`;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.title,
      image: imageUrl,
      description: stripHtml(p.desc),
      sku: p.sku,
      mpn: p.sku,
      category: p.type,
      url: productUrl,
      brand: {
        '@type': 'Brand',
        name: STORE.brand
      },
      offers: {
        '@type': 'Offer',
        url: productUrl,
        priceCurrency: 'ZAR',
        price: Number(p.price).toFixed(2),
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: {
          '@type': 'Organization',
          name: STORE.brand
        },
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: '99.00',
            currency: 'ZAR'
          },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'ZA'
          }
        },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy',
          applicableCountry: 'ZA',
          returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
          merchantReturnDays: 7,
          returnMethod: 'https://schema.org/ReturnByMail',
          returnFees: 'https://schema.org/ReturnShippingFees',
          itemCondition: 'https://schema.org/NewCondition'
        }
      }
    };

    if (hasOptions(p)) {
      schema.additionalProperty = [
        {
          '@type': 'PropertyValue',
          name: p.options.label,
          value: p.options.values.join(', ')
        }
      ];
    }

    return schema;
  }

  function updateJsonLd(schemaObj) {
    document.querySelectorAll('script#cc-jsonld, script[data-cc-jsonld]').forEach((el) => {
      el.remove();
    });
    if (!schemaObj) return;

    const jsonText = JSON.stringify(schemaObj, null, 2);
    JSON.parse(jsonText);

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'cc-jsonld';
    script.setAttribute('data-cc-jsonld', 'true');
    script.textContent = jsonText;
    document.head.appendChild(script);
  }

  /* ---------- Cart Storage & Calculations ---------- */

  function sanitizeCart(raw) {
    const clean = {};
    if (!raw || typeof raw !== 'object') return clean;

    for (const key of Object.keys(raw)) {
      const entry = raw[key];
      if (!entry || typeof entry !== 'object') continue;
      const product = byId(entry.id);
      if (!product) continue;

      const qty = Math.min(99, Math.max(0, parseInt(entry.qty, 10) || 0));
      if (qty <= 0) continue;

      let opt = typeof entry.opt === 'string' ? entry.opt.trim() : '';
      if (hasOptions(product)) {
        if (!product.options.values.includes(opt)) continue;
      } else {
        opt = '';
      }

      const normalizedKey = cartKey(product.id, opt);
      if (clean[normalizedKey]) {
        clean[normalizedKey].qty = Math.min(99, clean[normalizedKey].qty + qty);
      } else {
        clean[normalizedKey] = { id: product.id, opt, qty };
      }
    }
    return clean;
  }

  function migrateLegacyCartIfNeeded() {
    try {
      if (localStorage.getItem(CART_KEY) !== null) return;
      const legacyRaw = localStorage.getItem(LEGACY_CART_KEY);
      if (!legacyRaw) return;
      const legacy = JSON.parse(legacyRaw);
      if (!legacy || typeof legacy !== 'object') return;
      const migrated = {};
      for (const id of Object.keys(legacy)) {
        const product = byId(id);
        const qty = parseInt(legacy[id], 10) || 0;
        if (product && !hasOptions(product) && qty > 0) {
          migrated[id] = { id, opt: '', qty: Math.min(99, qty) };
        }
      }
      localStorage.setItem(CART_KEY, JSON.stringify(migrated));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (!raw) return {};
      return sanitizeCart(JSON.parse(raw));
    } catch (_) {
      return {};
    }
  }

  function setCart(cartObj) {
    const clean = sanitizeCart(cartObj);
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(clean));
    } catch (_) {
      // Ignore storage quota errors
    }
    syncCartChrome();
    return clean;
  }

  function shippingForSubtotal(sub) {
    if (!sub || sub <= 0) return 0;
    return sub >= FREE_DELIVERY_MIN ? 0 : DELIVERY_FEE;
  }

  function deliveryValueHtml(ship) {
    return ship === 0
      ? '<span class="free-tag">Free</span>'
      : `<span>${R(ship)}</span>`;
  }

  function deliveryLineText(ship) {
    return ship === 0 ? 'FREE' : R(ship);
  }

  function amountToFreeDelivery(sub) {
    return Math.round((FREE_DELIVERY_MIN - sub) * 100) / 100;
  }

  function deliveryFootnote(t) {
    if (t.ship === 0) {
      return 'Free delivery on orders of R750 or more · 7-day returns on unused, unopened items in original packaging.';
    }
    return `R99 delivery on orders under R750 · Add ${R(amountToFreeDelivery(t.sub))} more for free delivery · 7-day returns on unused, unopened items in original packaging.`;
  }

  function cartTotals() {
    const cart = getCart();
    const items = [];
    let count = 0;
    let sub = 0;

    for (const key of Object.keys(cart)) {
      const entry = cart[key];
      const product = byId(entry.id);
      if (!product) continue;
      const lineTotal = Math.round(product.price * entry.qty * 100) / 100;
      count += entry.qty;
      sub = Math.round((sub + lineTotal) * 100) / 100;
      items.push({
        key,
        id: product.id,
        opt: entry.opt,
        optLabel: hasOptions(product) ? product.options.label : '',
        qty: entry.qty,
        product,
        lineTotal
      });
    }

    // R99 delivery under R750, free at R750 and above
    const ship = shippingForSubtotal(sub);
    const total = Math.round((sub + ship) * 100) / 100;
    return { items, count, sub, ship, total };
  }

  function addToCart(id, qty, opt) {
    const product = byId(id);
    if (!product) return { ok: false, reason: 'not_found' };

    const chosenOpt = typeof opt === 'string' ? opt.trim() : '';
    if (hasOptions(product)) {
      if (!chosenOpt || !product.options.values.includes(chosenOpt)) {
        return { ok: false, reason: 'option_required' };
      }
    }

    const addQty = Math.min(99, Math.max(1, parseInt(qty, 10) || 1));
    const cart = getCart();
    const key = cartKey(product.id, chosenOpt);
    const existingQty = cart[key] ? cart[key].qty : 0;
    cart[key] = {
      id: product.id,
      opt: chosenOpt,
      qty: Math.min(99, existingQty + addQty)
    };
    setCart(cart);

    const optText = chosenOpt ? ` (${product.options.label}: ${chosenOpt})` : '';
    showToast(`Added ${product.title}${optText}`, true);
    return { ok: true, key };
  }

  function updateItemQty(key, newQty) {
    const cart = getCart();
    if (!cart[key]) return;
    const parsed = parseInt(newQty, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      delete cart[key];
    } else {
      cart[key].qty = Math.min(99, parsed);
    }
    setCart(cart);
    refreshCartViews();
  }

  function removeCartItem(key) {
    const cart = getCart();
    if (!cart[key]) return;
    delete cart[key];
    setCart(cart);
    refreshCartViews();
  }

  function refreshCartViews() {
    if (currentRoute === 'cart') renderCartPage();
    if (currentRoute === 'checkout') {
      const t = cartTotals();
      if (!t.count) {
        location.hash = '#/cart';
      } else {
        updateCheckoutSummary();
      }
    }
  }

  /* ---------- Chrome: Badge, Drawer, Mobile Bar, Toast ---------- */

  function syncCartChrome() {
    const t = cartTotals();
    badgeEl.textContent = String(t.count);
    badgeEl.classList.toggle('empty', t.count === 0);
    openDrawerBtn.setAttribute(
      'aria-label',
      t.count === 1 ? 'Open cart, 1 item' : `Open cart, ${t.count} items`
    );

    const hideMobileBar = t.count === 0 || ['cart', 'checkout', 'done'].includes(currentRoute);
    if (hideMobileBar) {
      mobileBar.hidden = true;
      document.body.classList.remove('has-mobile-bar');
    } else {
      const itemWord = t.count === 1 ? '1 item' : `${t.count} items`;
      mbarMeta.textContent = t.ship === 0
        ? `${itemWord} · Free delivery`
        : `${itemWord} · R99 delivery`;
      mbarTotal.textContent = R(t.total);
      mobileBar.hidden = false;
      document.body.classList.add('has-mobile-bar');
    }

    if (drawerIsOpen) {
      renderDrawer();
    }
  }

  function showToast(message, withViewCart) {
    clearTimeout(toastTimer);
    toastEl.innerHTML = `
      <span>${esc(message)}</span>
      ${withViewCart ? '<button type="button" class="toast-btn" data-toast-open-cart>View cart</button>' : ''}
    `;
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  function renderCartItemHTML(item) {
    const p = item.product;
    const optBadge = item.opt
      ? `<span class="cart-item-opt">${esc(item.optLabel || 'Option')}: ${esc(item.opt)}</span>`
      : '';
    return `
      <div class="cart-item" data-cart-key="${esc(item.key)}">
        <a href="#/product/${encodeURIComponent(p.id)}" aria-label="${esc(p.title)}">
          <img class="cart-thumb" src="${esc(p.img)}" alt="${esc(p.title)}" width="800" height="800" loading="lazy" decoding="async">
        </a>
        <div class="cart-item-info">
          <a class="cart-item-title" href="#/product/${encodeURIComponent(p.id)}">${esc(p.title)}</a>
          ${optBadge}
          <div class="cart-item-unit">${R(p.price)} each · incl. VAT</div>
          <div class="cart-item-actions">
            <div class="stepper compact" role="group" aria-label="Quantity for ${esc(p.title)}">
              <button type="button" class="stepper-btn" data-qty-dec="${esc(item.key)}" aria-label="Decrease quantity">−</button>
              <input type="number" class="stepper-val" min="1" max="99" value="${item.qty}" inputmode="numeric" data-qty-input="${esc(item.key)}" aria-label="Quantity">
              <button type="button" class="stepper-btn" data-qty-inc="${esc(item.key)}" aria-label="Increase quantity">+</button>
            </div>
            <span class="cart-line-total">${R(item.lineTotal)}</span>
            <button type="button" class="remove-btn" data-remove="${esc(item.key)}">Remove</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderDrawer() {
    const t = cartTotals();
    drawerCount.textContent = t.count ? `(${t.count})` : '';

    if (!t.items.length) {
      drawerBody.innerHTML = `
        <div class="empty-state drawer-empty">
          <p class="eyebrow">Cart</p>
          <h3>Your cart is empty</h3>
          <p>Browse home-care essentials. Delivery is R99 on orders under R750, and free from R750, anywhere in South Africa.</p>
          <a href="#/shop" class="btn btn-primary" data-close-drawer>Browse catalogue</a>
        </div>
      `;
      drawerFooter.innerHTML = '';
      drawerFooter.hidden = true;
      return;
    }

    drawerBody.innerHTML = `<div class="cart-list">${t.items.map(renderCartItemHTML).join('')}</div>`;
    drawerFooter.hidden = false;
    drawerFooter.innerHTML = `
      <div class="summary-rows">
        <div class="summary-row"><span>Subtotal</span><strong>${R(t.sub)}</strong></div>
        <div class="summary-row"><span>Delivery (SA nationwide)</span>${deliveryValueHtml(t.ship)}</div>
        <div class="summary-row total"><span>Total (incl. VAT)</span><span>${R(t.total)}</span></div>
      </div>
      <div class="summary-actions">
        <a href="#/checkout" class="btn btn-primary btn-block" data-close-drawer>Proceed to checkout</a>
        <a href="#/cart" class="btn btn-outline btn-block" data-close-drawer>View full cart</a>
      </div>
    `;
  }

  function openDrawer() {
    if (drawerIsOpen) return;
    clearTimeout(toastTimer);
    toastEl.hidden = true;
    lastFocusedBeforeDrawer = document.activeElement;
    drawerIsOpen = true;
    renderDrawer();
    drawerBackdrop.hidden = false;
    drawerEl.hidden = false;
    document.body.classList.add('drawer-open');
    openDrawerBtn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      drawerBackdrop.classList.add('open');
      drawerEl.classList.add('open');
      closeDrawerBtn.focus();
    });
  }

  function closeDrawer(restoreFocus) {
    if (!drawerIsOpen) return;
    drawerIsOpen = false;
    drawerBackdrop.classList.remove('open');
    drawerEl.classList.remove('open');
    document.body.classList.remove('drawer-open');
    openDrawerBtn.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      if (!drawerIsOpen) {
        drawerBackdrop.hidden = true;
        drawerEl.hidden = true;
      }
    }, 220);
    if (restoreFocus && lastFocusedBeforeDrawer && typeof lastFocusedBeforeDrawer.focus === 'function') {
      lastFocusedBeforeDrawer.focus();
    }
  }

  /* ---------- Reusable UI Components ---------- */

  function renderProductCard(p, eager) {
    const hasCompare = p.compare > 0;
    const savings = hasCompare && p.compare > p.price ? Math.round(p.compare - p.price) : 0;
    const isOptioned = hasOptions(p);
    const loadingAttr = eager ? '' : ' loading="lazy"';

    const metaNote = isOptioned
      ? `<span class="card-meta-opt">${esc(p.options.values.length)} sizes</span>`
      : '';

    const actionHtml = isOptioned
      ? `<a class="btn btn-outline card-btn" href="#/product/${encodeURIComponent(p.id)}">Select ${esc(p.options.label.toLowerCase())}</a>`
      : `<button type="button" class="btn btn-outline card-btn" data-quick-add="${esc(p.id)}">Add to cart</button>`;

    return `
      <article class="card">
        <a class="card-link" href="#/product/${encodeURIComponent(p.id)}">
          <div class="card-media">
            <img src="${esc(p.img)}" alt="${esc(p.title)}" width="800" height="800"${loadingAttr} decoding="async">
          </div>
          <div class="card-body">
            <div class="card-meta">
              <span class="card-type">${esc(p.type)}</span>
              ${metaNote}
            </div>
            <h3 class="card-title">${esc(p.title)}</h3>
            <div class="card-price-row">
              <span class="price">${R(p.price)}</span>
              ${hasCompare ? `<span class="was-price">${R(p.compare)}</span>` : ''}
              ${savings > 0 ? `<span class="save-note">Save R${savings}</span>` : ''}
            </div>
          </div>
        </a>
        <div class="card-foot">
          ${actionHtml}
        </div>
      </article>
    `;
  }

  /* ---------- Views ---------- */

  function renderHome() {
    const heroProduct = byId('home-heart-check-bundle') || PRODUCTS[0];
    const preferredIds = [
      'home-heart-check-bundle',
      'rossmax-upper-arm-bp-monitor-ch155f',
      'fingertip-pulse-oximeter-cms50dl',
      'folding-walking-frame-front-wheels',
      'shower-chair-height-adjustable',
      'nitrile-gloves-100'
    ];
    const featured = preferredIds.map(byId).filter(Boolean);
    if (featured.length < 6) {
      const seen = new Set(featured.map((p) => p.id));
      for (const p of PRODUCTS) {
        if (!seen.has(p.id)) {
          featured.push(p);
          seen.add(p.id);
        }
        if (featured.length >= 6) break;
      }
    }

    const departmentCols = COLLECTIONS.filter((c) => c.title !== 'Best Sellers');
    const categoryCards = departmentCols.map((c) => {
      const count = PRODUCTS.filter((p) => p.cols.includes(c.title)).length;
      const countStr = String(count).padStart(2, '0');
      return `
        <a class="cat-card" href="#/shop/${encodeURIComponent(c.title)}">
          <div class="cat-card-top">
            <h3 class="cat-title">${esc(c.title)}</h3>
            <span class="cat-count">${countStr} ${count === 1 ? 'item' : 'items'} <span class="cat-arrow" aria-hidden="true">→</span></span>
          </div>
          <p>${esc(c.desc)}</p>
        </a>
      `;
    }).join('');

    app.innerHTML = `
      <section class="hero" aria-label="Welcome to EJ Surgical Solutions Care Cupboard">
        <div class="hero-copy">
          <p class="eyebrow">SAHPRA-Licensed Medical Supplier · George, Western Cape</p>
          <h1>Clinical-grade home care, supplied directly to your door.</h1>
          <p class="hero-lead">Blood pressure monitors, pulse oximeters, wound dressings, carer supplies and bathroom mobility aids — sourced by EJ Surgical Solutions, serving doctors and clinics across the Garden Route. Courier delivery across South Africa is R99 on orders under R750, and free from R750.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#/shop">Browse catalogue</a>
            <a class="btn btn-outline" href="#/shop/Bundles">View care bundles</a>
          </div>
        </div>

        ${heroProduct ? `
        <a class="hero-feature" href="#/product/${encodeURIComponent(heroProduct.id)}" aria-label="Featured kit: ${esc(heroProduct.title)}">
          <div class="hero-feature-media">
            <img src="${esc(heroProduct.img)}" alt="${esc(heroProduct.title)}" width="800" height="800" decoding="async">
          </div>
          <div class="hero-feature-caption">
            <div>
              <span class="hero-feature-kicker">Featured Diagnostic Kit · ${esc(heroProduct.sku)}</span>
              <strong class="hero-feature-title">Home Heart-Check Bundle</strong>
            </div>
            <span class="hero-feature-price">${R(heroProduct.price)} <small>incl. VAT</small></span>
          </div>
        </a>
        ` : ''}
      </section>

      <section class="standards-bar" aria-label="Store commitments">
        <div class="standard-item">
          <span class="standard-num">01</span>
          <strong>Nationwide courier delivery</strong>
          <span>R99 delivery on orders under R750, and free delivery from R750, anywhere in South Africa.</span>
        </div>
        <div class="standard-item">
          <span class="standard-num">02</span>
          <strong>SAHPRA-licensed supplier</strong>
          <span>Supplied by EJ Surgical Solutions (Pty) Ltd, serving medical practices in the Garden Route.</span>
        </div>
        <div class="standard-item">
          <span class="standard-num">03</span>
          <strong>7-day unopened returns</strong>
          <span>Unused, unopened items returned in original packaging within 7 days of receipt.</span>
        </div>
        <div class="standard-item">
          <span class="standard-num">04</span>
          <strong>Direct George dispatch</strong>
          <span>Order and sizing assistance from our team via email or WhatsApp 081 736 1219.</span>
        </div>
      </section>

      <section class="section" aria-labelledby="home-featured-heading">
        <div class="section-head">
          <div>
            <p class="eyebrow">Selected Catalogue</p>
            <h2 id="home-featured-heading">Essential Instruments &amp; Home Care</h2>
          </div>
          <a class="section-link" href="#/shop">View all ${PRODUCTS.length} products <span aria-hidden="true">→</span></a>
        </div>
        <div class="product-grid">
          ${featured.map((p) => renderProductCard(p, true)).join('')}
        </div>
      </section>

      <section class="section section-departments" aria-labelledby="home-cats-heading">
        <div class="section-head">
          <div>
            <p class="eyebrow">Departments</p>
            <h2 id="home-cats-heading">Shop by Clinical Category</h2>
          </div>
          <a class="section-link" href="#/shop">Full catalogue <span aria-hidden="true">→</span></a>
        </div>
        <div class="cat-grid">
          ${categoryCards}
        </div>
      </section>
    `;
  }

  function getFilteredShopProducts() {
    const col = shopState.category;
    const q = shopState.query.trim().toLowerCase();

    let list = col ? PRODUCTS.filter((p) => p.cols.includes(col)) : PRODUCTS.slice();

    if (q) {
      list = list.filter((p) => {
        const hay = `${p.title} ${p.type} ${p.sku} ${stripHtml(p.desc)}`.toLowerCase();
        return hay.includes(q);
      });
    }

    if (shopState.sort === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (shopState.sort === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (shopState.sort === 'name-asc') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }

  function renderShopResultsOnly() {
    const list = getFilteredShopProducts();
    const gridEl = $('shop-grid');
    const countEl = $('shop-count');
    const clearBtn = $('shop-search-clear');
    if (!gridEl || !countEl) return;

    if (clearBtn) {
      clearBtn.hidden = !shopState.query.trim();
    }

    const label = list.length === 1 ? '1 product' : `${list.length} products`;
    const filterNote = shopState.query.trim()
      ? ` matching “${esc(shopState.query.trim())}”`
      : '';
    countEl.innerHTML = `Showing <strong>${label}</strong>${filterNote} · All prices in ZAR, incl. VAT · R99 delivery under R750, free from R750`;

    if (!list.length) {
      gridEl.innerHTML = `
        <div class="empty-state">
          <p class="eyebrow">No matches</p>
          <h2>No products found</h2>
          <p>Try a different search term or reset your department filter.</p>
          <button type="button" class="btn btn-primary" id="reset-shop-filters">Show all products</button>
        </div>
      `;
      return;
    }

    gridEl.innerHTML = `<div class="product-grid">${list.map(renderProductCard).join('')}</div>`;
  }

  function renderShop(rawCol) {
    let col = '';
    if (rawCol) {
      try {
        col = decodeURIComponent(rawCol);
      } catch (_) {
        col = rawCol;
      }
    }
    const validCol = COLLECTIONS.find((c) => c.title === col);
    shopState.category = validCol ? validCol.title : '';

    const chipsHtml = [
      `<a class="chip ${shopState.category === '' ? 'active' : ''}" href="#/shop" ${shopState.category === '' ? 'aria-current="true"' : ''}>All (${PRODUCTS.length})</a>`,
      ...COLLECTIONS.map((c) => {
        const active = c.title === shopState.category;
        return `<a class="chip ${active ? 'active' : ''}" href="#/shop/${encodeURIComponent(c.title)}" ${active ? 'aria-current="true"' : ''}>${esc(c.title)}</a>`;
      })
    ].join('');

    app.innerHTML = `
      <div class="shop-header">
        <p class="eyebrow">${shopState.category ? 'Department' : 'Complete Catalogue'}</p>
        <h1>${esc(shopState.category || 'All Products')}</h1>
        <p>${esc(validCol ? validCol.desc : 'Everyday home-care and medical essentials supplied by EJ Surgical Solutions. Prices in ZAR, VAT included. Delivery is R99 on orders under R750, and free from R750.')}</p>
      </div>

      <div class="chips-scroller" role="navigation" aria-label="Product categories">
        ${chipsHtml}
      </div>

      <div class="shop-controls">
        <div class="search-wrap">
          <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <label for="shop-search" class="sr-only">Search products</label>
          <input type="search" id="shop-search" class="search-input" placeholder="Search products (e.g. gloves, oximeter, nappies)..." value="${esc(shopState.query)}" autocomplete="off">
          <button type="button" id="shop-search-clear" class="search-clear" aria-label="Clear search" ${shopState.query ? '' : 'hidden'}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="sort-wrap">
          <label for="shop-sort">Sort by</label>
          <select id="shop-sort" class="sort-select">
            <option value="featured" ${shopState.sort === 'featured' ? 'selected' : ''}>Featured</option>
            <option value="price-asc" ${shopState.sort === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price-desc" ${shopState.sort === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="name-asc" ${shopState.sort === 'name-asc' ? 'selected' : ''}>Name: A–Z</option>
          </select>
        </div>
      </div>

      <p class="results-meta" id="shop-count" aria-live="polite"></p>
      <div id="shop-grid"></div>
    `;

    const searchInput = $('shop-search');
    const sortSelect = $('shop-sort');
    const clearBtn = $('shop-search-clear');

    searchInput.addEventListener('input', () => {
      shopState.query = searchInput.value;
      renderShopResultsOnly();
    });

    clearBtn.addEventListener('click', () => {
      shopState.query = '';
      searchInput.value = '';
      renderShopResultsOnly();
      searchInput.focus();
    });

    sortSelect.addEventListener('change', () => {
      shopState.sort = sortSelect.value;
      renderShopResultsOnly();
    });

    renderShopResultsOnly();
  }

  function renderProduct(rawId) {
    let id = rawId || '';
    try {
      id = decodeURIComponent(id);
    } catch (_) {
      // Keep rawId
    }
    const p = byId(id);
    if (!p) {
      updateJsonLd(null);
      app.innerHTML = `
        <div class="empty-state">
          <h1>Product not found</h1>
          <p>We couldn't find the product you were looking for.</p>
          <a href="#/shop" class="btn btn-primary">Browse all products</a>
        </div>
      `;
      return;
    }

    updateJsonLd(buildProductJsonLd(p));

    const isOptioned = hasOptions(p);
    const hasCompare = p.compare > 0;
    const savings = hasCompare && p.compare > p.price ? Math.round(p.compare - p.price) : 0;

    const optionsHtml = isOptioned
      ? `
        <div class="option-group">
          <label for="opt-select">${esc(p.options.label)} <span class="req" aria-hidden="true">*</span></label>
          <select id="opt-select" class="option-select" required aria-required="true" aria-describedby="opt-error">
            <option value="">Select ${esc(p.options.label.toLowerCase())}...</option>
            ${p.options.values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}
          </select>
          <p class="field-error" id="opt-error" role="alert" hidden></p>
        </div>
      `
      : '';

    const related = PRODUCTS.filter((x) => x.id !== p.id && x.type === p.type).slice(0, 3);

    app.innerHTML = `
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/">Home</a>
        <span aria-hidden="true">/</span>
        <a href="#/shop">Catalogue</a>
        <span aria-hidden="true">/</span>
        <a href="#/shop/${encodeURIComponent(p.type)}">${esc(p.type)}</a>
      </nav>

      <div class="pd-layout">
        <div class="pd-media">
          <img src="${esc(p.img)}" alt="${esc(p.title)}" width="800" height="800">
        </div>

        <div class="pd-panel">
          <div class="pd-head-meta">
            <span class="pd-kicker">${esc(p.type)}</span>
            <span class="pd-sku">SKU ${esc(p.sku || p.id)}</span>
          </div>
          <h1 class="pd-title">${esc(p.title)}</h1>

          <div class="pd-price-box">
            <span class="pd-price">${R(p.price)}</span>
            ${hasCompare ? `<span class="pd-was">${R(p.compare)}</span>` : ''}
            ${savings > 0 ? `<span class="pd-save">Save R${savings}</span>` : ''}
            <span class="pd-vat">ZAR · VAT included · R99 delivery under R750, free from R750</span>
          </div>

          <form id="pd-form" novalidate>
            ${optionsHtml}

            <div class="pd-buy-row">
              <div class="stepper" role="group" aria-label="Quantity">
                <button type="button" class="stepper-btn" id="pd-qty-dec" aria-label="Decrease quantity">−</button>
                <input type="number" id="pd-qty" class="stepper-val" min="1" max="99" value="1" inputmode="numeric" aria-label="Quantity">
                <button type="button" class="stepper-btn" id="pd-qty-inc" aria-label="Increase quantity">+</button>
              </div>
              <button type="submit" class="btn btn-primary" id="pd-add-btn">Add to cart</button>
            </div>
          </form>

          <div class="pd-desc">${p.desc}</div>

          <dl class="pd-notes">
            <div class="pd-note-row">
              <dt>Delivery</dt>
              <dd>R99 courier delivery on orders under R750, free from R750, across South Africa (<a href="#/page/shipping-policy">Shipping policy</a>).</dd>
            </div>
            <div class="pd-note-row">
              <dt>Returns</dt>
              <dd>7-day returns from receipt on unused, unopened items in original packaging (<a href="#/page/returns-refunds">Returns policy</a>).</dd>
            </div>
            <div class="pd-note-row">
              <dt>Provenance</dt>
              <dd>Supplied by EJ Surgical Solutions (Pty) Ltd, a SAHPRA-licensed medical supplier in George, Western Cape.</dd>
            </div>
          </dl>
        </div>
      </div>

      ${related.length ? `
        <section class="section" aria-labelledby="related-heading">
          <div class="section-head">
            <div>
              <p class="eyebrow">Related Supply</p>
              <h2 id="related-heading">More in ${esc(p.type)}</h2>
            </div>
            <a class="section-link" href="#/shop/${encodeURIComponent(p.type)}">View all <span aria-hidden="true">→</span></a>
          </div>
          <div class="product-grid">
            ${related.map(renderProductCard).join('')}
          </div>
        </section>
      ` : ''}
    `;

    const qtyInput = $('pd-qty');
    const decBtn = $('pd-qty-dec');
    const incBtn = $('pd-qty-inc');
    const optSelect = $('opt-select');
    const optError = $('opt-error');
    const addBtn = $('pd-add-btn');

    decBtn.addEventListener('click', () => {
      const val = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1);
      qtyInput.value = String(val);
    });

    incBtn.addEventListener('click', () => {
      const val = Math.min(99, (parseInt(qtyInput.value, 10) || 1) + 1);
      qtyInput.value = String(val);
    });

    if (optSelect && optError) {
      optSelect.addEventListener('change', () => {
        if (optSelect.value) {
          optSelect.removeAttribute('aria-invalid');
          optError.hidden = true;
          optError.textContent = '';
        }
      });
    }

    $('pd-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const qty = Math.min(99, Math.max(1, parseInt(qtyInput.value, 10) || 1));
      qtyInput.value = String(qty);
      const chosenOpt = optSelect ? optSelect.value : '';

      if (isOptioned && !chosenOpt) {
        optSelect.setAttribute('aria-invalid', 'true');
        optError.textContent = `Please select a ${p.options.label.toLowerCase()} before adding to cart.`;
        optError.hidden = false;
        optSelect.focus();
        return;
      }

      const res = addToCart(p.id, qty, chosenOpt);
      if (res.ok) {
        addBtn.textContent = 'Added to cart ✓';
        setTimeout(() => {
          if (addBtn) addBtn.textContent = 'Add to cart';
        }, 1400);
      }
    });
  }

  function renderCartPage() {
    const t = cartTotals();

    if (!t.items.length) {
      app.innerHTML = `
        <div class="page-head">
          <p class="eyebrow">Order</p>
          <h1>Your cart</h1>
        </div>
        <div class="empty-state">
          <h2>Your cart is currently empty</h2>
          <p>Explore our home-care and medical essentials. Delivery is R99 on orders under R750, and free from R750, across South Africa.</p>
          <a href="#/shop" class="btn btn-primary">Browse catalogue</a>
        </div>
      `;
      return;
    }

    app.innerHTML = `
      <div class="page-head">
        <p class="eyebrow">Order Review</p>
        <h1>Your cart <span class="head-count">(${t.count} ${t.count === 1 ? 'item' : 'items'})</span></h1>
      </div>
      <div class="cart-layout">
        <section class="cart-main" aria-label="Cart items">
          <div class="cart-list">
            ${t.items.map(renderCartItemHTML).join('')}
          </div>
        </section>

        <aside class="panel summary-panel" aria-label="Order summary">
          <h2>Order summary</h2>
          <div class="summary-rows">
            <div class="summary-row"><span>Subtotal</span><strong>${R(t.sub)}</strong></div>
            <div class="summary-row"><span>Delivery (SA nationwide)</span>${deliveryValueHtml(t.ship)}</div>
            <div class="summary-row total"><span>Total (incl. VAT)</span><span>${R(t.total)}</span></div>
          </div>
          <div class="summary-actions">
            <a href="#/checkout" class="btn btn-primary btn-block">Proceed to checkout</a>
            <a href="#/shop" class="btn btn-outline btn-block">Continue shopping</a>
          </div>
          <p class="summary-footnote">
            ${deliveryFootnote(t)}
          </p>
        </aside>
      </div>
    `;
  }

  function renderCheckoutSummaryHtml(t) {
    return `
      <h2>Order summary (${t.count})</h2>
      <ul class="mini-summary-list">
        ${t.items.map((item) => `
          <li class="mini-summary-item">
            <div>
              <strong>${item.qty} × ${esc(item.product.title)}</strong>
              ${item.opt ? `<div class="muted" style="font-size:0.82rem">${esc(item.optLabel || 'Option')}: ${esc(item.opt)}</div>` : ''}
            </div>
            <strong style="white-space:nowrap">${R(item.lineTotal)}</strong>
          </li>
        `).join('')}
      </ul>
      <div class="summary-rows" style="margin-bottom:0">
        <div class="summary-row"><span>Subtotal</span><strong>${R(t.sub)}</strong></div>
        <div class="summary-row"><span>Delivery</span>${deliveryValueHtml(t.ship)}</div>
        <div class="summary-row total"><span>Total (incl. VAT)</span><span>${R(t.total)}</span></div>
      </div>
    `;
  }

  function updateCheckoutSummary() {
    const t = cartTotals();
    const box = $('checkout-summary-box');
    if (box) box.innerHTML = renderCheckoutSummaryHtml(t);
    const btnTotal = $('checkout-btn-total');
    if (btnTotal) btnTotal.textContent = R(t.total);
  }

  function renderCheckout() {
    const t = cartTotals();
    if (!t.count) {
      location.hash = '#/cart';
      return;
    }

    const payOrder = ['yoco', 'payfast', 'eft'];
    const payHtml = payOrder.map((pid) => {
      const m = PAYMENT_METHODS[pid];
      const checked = pid === 'eft';
      return `
        <label class="pay-option ${checked ? 'selected' : ''}" data-pay-card="${m.id}">
          <input type="radio" name="payment" value="${m.id}" ${checked ? 'checked' : ''}>
          <span class="pay-option-body">
            <span class="pay-option-head">
              <strong>${esc(m.label)}</strong>
              <span class="pay-badge">${esc(m.badge)}</span>
            </span>
            <span class="pay-option-desc">${esc(m.desc)}</span>
          </span>
        </label>
      `;
    }).join('');

    app.innerHTML = `
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/cart">← Back to cart</a>
      </nav>
      <div class="page-head">
        <p class="eyebrow">Dispatch &amp; Payment</p>
        <h1>Checkout</h1>
      </div>

      <div class="checkout-grid">
        <form id="checkout-form" class="checkout-form" novalidate>
          <div class="form-section">
            <h2><span class="step-num">01</span> Contact details</h2>
            <div class="form-grid">
              <div class="field">
                <label for="f-name">Full name <span class="req" aria-hidden="true">*</span></label>
                <input id="f-name" name="name" type="text" required autocomplete="name" placeholder="e.g. Thabo Mokoena">
                <p class="field-error" id="err-name" role="alert" hidden></p>
              </div>
            </div>
            <div class="form-grid two-col form-row-gap">
              <div class="field">
                <label for="f-phone">Phone / WhatsApp <span class="req" aria-hidden="true">*</span></label>
                <input id="f-phone" name="phone" type="tel" required autocomplete="tel" placeholder="e.g. 082 123 4567">
                <p class="field-error" id="err-phone" role="alert" hidden></p>
              </div>
              <div class="field">
                <label for="f-email">Email address <span class="req" aria-hidden="true">*</span></label>
                <input id="f-email" name="email" type="email" required autocomplete="email" placeholder="you@example.co.za">
                <p class="field-error" id="err-email" role="alert" hidden></p>
              </div>
            </div>
          </div>

          <div class="form-section">
            <h2><span class="step-num">02</span> Delivery address (South Africa)</h2>
            <div class="form-grid">
              <div class="field">
                <label for="f-street">Street address <span class="req" aria-hidden="true">*</span></label>
                <input id="f-street" name="street" type="text" required autocomplete="street-address" placeholder="House / complex number and street name">
                <p class="field-error" id="err-street" role="alert" hidden></p>
              </div>
            </div>
            <div class="form-grid two-col form-row-gap">
              <div class="field">
                <label for="f-city">Suburb &amp; Town / City <span class="req" aria-hidden="true">*</span></label>
                <input id="f-city" name="city" type="text" required autocomplete="address-level2" placeholder="e.g. Heatherlands, George">
                <p class="field-error" id="err-city" role="alert" hidden></p>
              </div>
              <div class="field">
                <label for="f-postal">Postal code <span class="req" aria-hidden="true">*</span></label>
                <input id="f-postal" name="postal" type="text" required inputmode="numeric" autocomplete="postal-code" placeholder="e.g. 6529">
                <p class="field-error" id="err-postal" role="alert" hidden></p>
              </div>
            </div>
            <div class="form-grid form-row-gap">
              <div class="field">
                <label for="f-notes">Delivery notes (optional)</label>
                <textarea id="f-notes" name="notes" rows="2" placeholder="Gate code, estate instructions, or preferred delivery note"></textarea>
              </div>
            </div>
          </div>

          <div class="form-section">
            <h2><span class="step-num">03</span> Payment method</h2>
            <div class="pay-options" role="radiogroup" aria-label="Payment method">
              ${payHtml}
            </div>
            <div class="pay-notice" id="pay-link-notice" role="note" hidden>
              Secure card payment link will be sent by email/WhatsApp when we confirm your order.
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block checkout-submit">
            Place order · <span id="checkout-btn-total">${R(t.total)}</span>
          </button>
          <p class="checkout-footnote">
            R99 delivery under R750, free from R750 · Prices in ZAR incl. VAT
          </p>
        </form>

        <aside class="panel summary-panel" id="checkout-summary-box" aria-label="Order summary">
          ${renderCheckoutSummaryHtml(t)}
        </aside>
      </div>
    `;

    const form = $('checkout-form');
    const payNotice = $('pay-link-notice');

    function syncPaymentUI() {
      const selected = form.querySelector('input[name="payment"]:checked');
      const val = selected ? selected.value : 'eft';
      form.querySelectorAll('.pay-option').forEach((card) => {
        card.classList.toggle('selected', card.dataset.payCard === val);
      });
      const method = PAYMENT_METHODS[val] || PAYMENT_METHODS.eft;
      if (method.cardLinkNote) {
        payNotice.textContent = method.cardLinkNote;
        payNotice.hidden = false;
      } else {
        payNotice.hidden = true;
      }
    }

    form.querySelectorAll('input[name="payment"]').forEach((radio) => {
      radio.addEventListener('change', syncPaymentUI);
    });
    syncPaymentUI();

    function setFieldError(inputId, errId, msg) {
      const input = $(inputId);
      const err = $(errId);
      if (!input || !err) return;
      if (msg) {
        input.setAttribute('aria-invalid', 'true');
        err.textContent = msg;
        err.hidden = false;
      } else {
        input.removeAttribute('aria-invalid');
        err.textContent = '';
        err.hidden = true;
      }
    }

    ['name', 'phone', 'email', 'street', 'city', 'postal'].forEach((field) => {
      const el = $('f-' + field);
      if (el) {
        el.addEventListener('input', () => setFieldError('f-' + field, 'err-' + field, ''));
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const latest = cartTotals();
      if (!latest.count) {
        location.hash = '#/cart';
        return;
      }

      const name = $('f-name').value.trim();
      const phone = $('f-phone').value.trim();
      const email = $('f-email').value.trim();
      const street = $('f-street').value.trim();
      const city = $('f-city').value.trim();
      const postal = $('f-postal').value.trim();
      const notes = $('f-notes').value.trim();
      const payRadio = form.querySelector('input[name="payment"]:checked');
      const paymentId = payRadio && PAYMENT_METHODS[payRadio.value] ? payRadio.value : 'eft';
      const payment = PAYMENT_METHODS[paymentId];

      let firstInvalid = null;
      function check(inputId, errId, cond, msg) {
        if (!cond) {
          setFieldError(inputId, errId, msg);
          if (!firstInvalid) firstInvalid = $(inputId);
        } else {
          setFieldError(inputId, errId, '');
        }
      }

      const phoneDigits = phone.replace(/\D/g, '');
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      check('f-name', 'err-name', name.length >= 2, 'Please enter your full name.');
      check('f-phone', 'err-phone', phoneDigits.length >= 9, 'Please enter a valid phone or WhatsApp number.');
      check('f-email', 'err-email', emailOk, 'Please enter a valid email address.');
      check('f-street', 'err-street', street.length >= 3, 'Please enter your street address.');
      check('f-city', 'err-city', city.length >= 2, 'Please enter your suburb and town/city.');
      check('f-postal', 'err-postal', postal.length >= 4, 'Please enter your postal code.');

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const no = 'CC' + Date.now().toString().slice(-7);
      const fullAddress = `${street}, ${city}, ${postal}`;
      const lines = latest.items.map((item) => {
        const optPart = item.opt ? ` (${item.optLabel || 'Option'}: ${item.opt})` : '';
        return `${item.qty} x ${item.product.title}${optPart} = ${R(item.lineTotal)}`;
      });

      const paymentSummaryLine =
        payment.id === 'eft'
          ? `Payment method: ${payment.label} (reference ${no})`
          : `Payment method: ${payment.label} (secure card payment link requested)`;

      const msg = [
        `${STORE.brand} – ${STORE.shopName} order ${no}`,
        '',
        ...lines,
        '',
        `Subtotal: ${R(latest.sub)}`,
        `Delivery: ${deliveryLineText(latest.ship)}`,
        `TOTAL: ${R(latest.total)} (ZAR incl. VAT)`,
        '',
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Email: ${email}`,
        `Address: ${fullAddress}`,
        `Notes: ${notes || '-'}`,
        '',
        paymentSummaryLine
      ].join('\n');

      const orderRecord = {
        no,
        msg,
        total: latest.total,
        sub: latest.sub,
        ship: latest.ship,
        payment: payment.id,
        paymentLabel: payment.label,
        items: latest.items.map((i) => ({
          title: i.product.title,
          opt: i.opt,
          optLabel: i.optLabel,
          qty: i.qty,
          lineTotal: i.lineTotal
        }))
      };

      try {
        localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(orderRecord));
      } catch (_) {
        // Ignore storage errors
      }
      setCart({});
      location.hash = '#/done';
    });
  }

  function copyToClipboard(text, btn) {
    function markCopied() {
      if (!btn) return;
      const prev = btn.textContent;
      btn.textContent = 'Copied ✓';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = prev;
        btn.classList.remove('copied');
      }, 1600);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(() => fallbackCopy(text, markCopied));
    } else {
      fallbackCopy(text, markCopied);
    }
  }

  function fallbackCopy(text, onDone) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      onDone();
    } catch (_) {
      showToast('Please select and copy the text manually.', false);
    }
    document.body.removeChild(ta);
  }

  function renderDone() {
    let o = null;
    try {
      o = JSON.parse(localStorage.getItem(LAST_ORDER_KEY) || 'null');
    } catch (_) {
      o = null;
    }

    if (!o || !o.no) {
      location.hash = '#/';
      return;
    }

    const payMethod = PAYMENT_METHODS[o.payment] || PAYMENT_METHODS.eft;
    const mailHref = `mailto:${STORE.email}?subject=${encodeURIComponent(`${STORE.brand} – ${STORE.shopName} order ${o.no}`)}&body=${encodeURIComponent(o.msg)}`;
    const waHref = `https://wa.me/${STORE.whatsappNumber}?text=${encodeURIComponent(o.msg)}`;

    let step2Html = '';
    if (payMethod.id === 'eft') {
      const amountText = R(o.total);
      step2Html = `
        <section class="step-card" aria-labelledby="done-step2-heading">
          <span class="step-kicker">Step 2 · EFT payment</span>
          <h2 id="done-step2-heading">Pay ${amountText} by EFT</h2>
          <p class="muted" style="margin:0 0 8px">Transfer into our Capitec Business account using your order number as reference:</p>
          <table class="eft-table">
            <tbody>
              <tr>
                <th scope="row">Account name</th>
                <td>
                  <div class="eft-val-cell">
                    <span>${esc(STORE.eft.accountName)}</span>
                    <button type="button" class="copy-btn" data-copy="${esc(STORE.eft.accountName)}" aria-label="Copy account name">Copy</button>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">Bank</th>
                <td>${esc(STORE.eft.bank)}</td>
              </tr>
              <tr>
                <th scope="row">Account number</th>
                <td>
                  <div class="eft-val-cell">
                    <span>${esc(STORE.eft.accountNumber)}</span>
                    <button type="button" class="copy-btn" data-copy="${esc(STORE.eft.accountNumber)}" aria-label="Copy account number">Copy</button>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">Branch code</th>
                <td>
                  <div class="eft-val-cell">
                    <span>${esc(STORE.eft.branchCode)}</span>
                    <button type="button" class="copy-btn" data-copy="${esc(STORE.eft.branchCode)}" aria-label="Copy branch code">Copy</button>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">Reference</th>
                <td>
                  <div class="eft-val-cell">
                    <span>${esc(o.no)}</span>
                    <button type="button" class="copy-btn" data-copy="${esc(o.no)}" aria-label="Copy payment reference">Copy</button>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">Amount</th>
                <td>
                  <div class="eft-val-cell">
                    <span>${esc(amountText)}</span>
                    <button type="button" class="copy-btn" data-copy="${esc(Number(o.total).toFixed(2))}" aria-label="Copy amount">Copy</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="muted" style="font-size:0.88rem;margin:10px 0 0">
            Please use <strong>${esc(o.no)}</strong> as your payment reference and email proof of payment to
            <a href="mailto:${STORE.email}">${STORE.email}</a> (or WhatsApp ${STORE.whatsappDisplay}). We dispatch once payment clears.
          </p>
        </section>
      `;
    } else {
      step2Html = `
        <section class="step-card" aria-labelledby="done-step2-heading">
          <span class="step-kicker">Step 2 · ${esc(payMethod.label)}</span>
          <h2 id="done-step2-heading">Card / Payment Link</h2>
          <div class="pay-notice" style="margin-top:0">
            ${esc(payMethod.cardLinkNote)}
          </div>
          <p class="muted" style="font-size:0.9rem;margin:12px 0 0">
            Once you send us your order in Step 1, EJ Surgical Solutions will confirm stock and send your secure ${esc(payMethod.label)} payment link for <strong>${R(o.total)}</strong>.
          </p>
        </section>
      `;
    }

    app.innerHTML = `
      <div class="done-wrap">
        <div class="done-banner">
          <p class="eyebrow">Order Recorded</p>
          <h1>Thank you — Order ${esc(o.no)} is ready</h1>
          <p>Payment method: <strong>${esc(payMethod.label)}</strong> · Total: <strong>${R(o.total)}</strong> (${o.ship === 0 ? 'Free courier delivery' : `${R(o.ship)} courier delivery`})</p>
        </div>

        <section class="step-card" aria-labelledby="done-step1-heading">
          <span class="step-kicker">Step 01 · Dispatch Confirmation</span>
          <h2 id="done-step1-heading">Send us your order summary</h2>
          <p class="muted step-intro">Send via WhatsApp or Email below so our George dispatch desk can confirm stock and book your courier delivery:</p>
          <div class="done-actions">
            <a class="btn btn-primary" id="wa" href="${waHref}" target="_blank" rel="noopener">Send on WhatsApp</a>
            <a class="btn btn-outline" id="mail" href="${mailHref}">Send via Email</a>
            <button type="button" class="btn btn-outline" data-copy-order>Copy order summary</button>
          </div>
        </section>

        ${step2Html}

        <section class="step-card" aria-labelledby="done-summary-heading">
          <span class="step-kicker">Reference Copy</span>
          <h2 id="done-summary-heading">Full order summary</h2>
          <pre class="order-pre">${esc(o.msg)}</pre>
          <div class="done-actions">
            <a href="#/shop" class="btn btn-outline">Return to catalogue</a>
          </div>
        </section>
      </div>
    `;

    const copyOrderBtn = app.querySelector('[data-copy-order]');
    if (copyOrderBtn) {
      copyOrderBtn.addEventListener('click', () => copyToClipboard(o.msg, copyOrderBtn));
    }
  }

  function renderPage(slug) {
    const content = PAGES[slug];
    if (!content) {
      app.innerHTML = `
        <div class="empty-state">
          <h1>Page not found</h1>
          <p>The page you requested doesn't exist.</p>
          <a href="#/" class="btn btn-primary">Back to home</a>
        </div>
      `;
      return;
    }
    app.innerHTML = `<article class="prose">${content}</article>`;
  }

  /* ---------- Router ---------- */

  function updateNavActive(routeName, param) {
    document.querySelectorAll('.main-nav a[data-nav]').forEach((a) => {
      const key = a.dataset.nav;
      const isCurrent =
        (key === 'shop' && (routeName === 'shop' || routeName === 'product')) ||
        (routeName === 'page' && key === param);
      if (isCurrent) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }

  function route() {
    closeDrawer(false);
    const hash = location.hash || '#/';
    const parts = hash.replace(/^#\/?/, '').split('/');
    const section = parts[0] || '';
    const param = parts.slice(1).join('/');

    currentRoute = section || 'home';
    window.scrollTo(0, 0);

    switch (section) {
      case '':
        renderHome();
        updateJsonLd(buildHomeJsonLd());
        break;
      case 'shop':
        updateJsonLd(null);
        renderShop(param);
        break;
      case 'product':
        renderProduct(param);
        break;
      case 'cart':
        updateJsonLd(null);
        renderCartPage();
        break;
      case 'checkout':
        updateJsonLd(null);
        renderCheckout();
        break;
      case 'done':
        updateJsonLd(null);
        renderDone();
        break;
      case 'page':
        updateJsonLd(null);
        renderPage(param);
        break;
      default:
        renderHome();
        updateJsonLd(buildHomeJsonLd());
        break;
    }

    updateNavActive(section, param);
    syncCartChrome();
  }

  /* ---------- Global Event Delegation ---------- */

  document.addEventListener('click', (e) => {
    const quickAdd = e.target.closest('[data-quick-add]');
    if (quickAdd) {
      const id = quickAdd.dataset.quickAdd;
      const res = addToCart(id, 1, '');
      if (res.ok) {
        const orig = quickAdd.textContent;
        quickAdd.textContent = 'Added ✓';
        setTimeout(() => {
          quickAdd.textContent = orig;
        }, 1200);
      }
      return;
    }

    const decBtn = e.target.closest('[data-qty-dec]');
    if (decBtn) {
      const key = decBtn.dataset.qtyDec;
      const cart = getCart();
      if (cart[key]) updateItemQty(key, cart[key].qty - 1);
      return;
    }

    const incBtn = e.target.closest('[data-qty-inc]');
    if (incBtn) {
      const key = incBtn.dataset.qtyInc;
      const cart = getCart();
      if (cart[key]) updateItemQty(key, cart[key].qty + 1);
      return;
    }

    const remBtn = e.target.closest('[data-remove]');
    if (remBtn) {
      removeCartItem(remBtn.dataset.remove);
      return;
    }

    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      copyToClipboard(copyBtn.dataset.copy, copyBtn);
      return;
    }

    if (e.target.closest('[data-toast-open-cart]')) {
      toastEl.hidden = true;
      openDrawer();
      return;
    }

    if (e.target.closest('[data-close-drawer]')) {
      closeDrawer(false);
      return;
    }

    if (e.target.closest('#reset-shop-filters')) {
      shopState.query = '';
      shopState.sort = 'featured';
      shopState.category = '';
      if (location.hash !== '#/shop') {
        location.hash = '#/shop';
      } else {
        renderShop('');
      }
    }
  });

  document.addEventListener('change', (e) => {
    const qtyInput = e.target.closest('[data-qty-input]');
    if (qtyInput) {
      updateItemQty(qtyInput.dataset.qtyInput, qtyInput.value);
    }
  });

  openDrawerBtn.addEventListener('click', openDrawer);
  mbarOpen.addEventListener('click', openDrawer);
  closeDrawerBtn.addEventListener('click', () => closeDrawer(true));
  drawerBackdrop.addEventListener('click', () => closeDrawer(true));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawerIsOpen) {
      closeDrawer(true);
    }
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) {
      syncCartChrome();
      refreshCartViews();
    }
  });

  /* ---------- Init ---------- */
  migrateLegacyCartIfNeeded();
  route();
})();
