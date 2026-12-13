// Shared navigation bar: links between pages + login state (uses /api/auth/me).
// Add <script src="/nav.js"></script> before </body> in any page.
(function () {
  'use strict';

  function el(tag, props, text) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) { e[k] = props[k]; });
    if (text) e.textContent = text;
    return e;
  }

  async function currentUser() {
    try {
      var res = await fetch('/api/auth/me');
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      return null; // auth module down: show the logged-out nav instead of crashing
    }
  }

  async function render() {
    var nav = document.getElementById('nav');
    if (!nav) {
      nav = el('nav', { id: 'nav' });
      document.body.insertBefore(nav, document.body.firstChild);
    }
    nav.style.cssText = 'display:flex;gap:16px;align-items:center;flex-wrap:wrap;' +
      'padding:10px 24px;background:#f4f7fb;border-bottom:1px solid #d5dde8;' +
      'font-family:Arial,sans-serif;';
    nav.textContent = '';

    var user = await currentUser();

    var links = [
      ['/', 'Home'],
      ['/catalog/index.html', 'Catalog'],
      ['/cart/index.html', 'Cart']
    ];
    if (user) links.push(['/orders/index.html', 'Orders']);
    if (user && user.is_admin) links.push(['/admin/index.html', 'Admin']);

    links.forEach(function (l) {
      var a = el('a', { href: l[0] }, l[1]);
      a.style.cssText = 'color:#1a4f8a;text-decoration:none;font-weight:bold;';
      nav.appendChild(a);
    });

    var right = el('span');
    right.style.cssText = 'margin-left:auto;display:flex;gap:12px;align-items:center;';

    if (user) {
      right.appendChild(el('span', null, 'Hello, ' + user.username));
      var btn = el('button', { type: 'button' }, 'Logout');
      btn.style.cssText = 'padding:6px 12px;border:0;border-radius:4px;' +
        'background:#1a4f8a;color:#fff;cursor:pointer;';
      btn.addEventListener('click', async function () {
        try { await fetch('/api/auth/logout', { method: 'POST' }); } catch (e) {}
        window.location.href = '/';
      });
      right.appendChild(btn);
    } else {
      [['/m1_auth/m1_login.html', 'Login'], ['/m1_auth/m1_register.html', 'Register']]
        .forEach(function (l) {
          var a = el('a', { href: l[0] }, l[1]);
          a.style.cssText = 'color:#1a4f8a;text-decoration:none;';
          right.appendChild(a);
        });
    }
    nav.appendChild(right);
  }

  document.addEventListener('DOMContentLoaded', render);
})();