'use strict';

const STORAGE_KEY = 'itcs333_local_cart_items';
let productNames = {};
let productPrices = {};
let currentItems = [];
let nextLineId = 1;

function loadLocalCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveLocalCart(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (_) {}
}

function syncNextLineId(items) {
  let maxId = 0;
  for (const item of items) {
    const num = Number(item.id ?? item.line_id ?? 0);
    if (Number.isFinite(num) && num > maxId) {
      maxId = num;
    }
  }
  nextLineId = Math.max(nextLineId, maxId + 1);
}

async function loadCatalogMap() {
  try {
    const res = await fetch('/api/catalog/products');
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data)
      ? data
      : (data.data || data.products || data.items || []);

    const names = {};
    const prices = {};

    for (const p of list) {
      if (p && p.id != null) {
        const key = String(p.id);
        names[key] = p.name || p.title || `Product #${p.id}`;
        const rawPrice = Number(p.price ?? p.unit_price ?? 0);
        prices[key] = Number.isFinite(rawPrice) ? rawPrice : 0;
      }
    }

    productNames = names;
    productPrices = prices;
  } catch (_) {}
}

function getCartItemsFromResponse(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.items)) return data.items;
  if (data.data && Array.isArray(data.data.items)) return data.data.items;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.cart)) return data.cart;
  return [];
}

function formatMoney(value) {
  const num = Number(value);
  return `$${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
}

function fixTotalLabel(grandTotal) {
  const totalEl = document.querySelector('#cart-total, #total-price, .cart-total');
  if (!totalEl) return;

  const formatted = formatMoney(grandTotal);
  const parentText = (totalEl.parentElement ? totalEl.parentElement.textContent : '') || '';
  if (parentText.includes('Total:') && !totalEl.textContent.includes('Total:')) {
    totalEl.textContent = formatted;
  } else {
    totalEl.textContent = `Total: ${formatted}`;
  }
}

function renderCart(items) {
  currentItems = Array.isArray(items) ? items : [];
  syncNextLineId(currentItems);
  saveLocalCart(currentItems);

  const tbody = document.querySelector('#cart-body, #cart-items, tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  let grandTotal = 0;

  if (!currentItems.length) {
    tbody.innerHTML = '<tr><td colspan="7">Cart is empty</td></tr>';
    fixTotalLabel(0);
    return;
  }

  for (const item of currentItems) {
    const lineId = item.id ?? item.line_id ?? item.cart_item_id ?? '';
    const productId = item.product_id ?? item.productId ?? '';
    const key = String(productId);
    const name = item.product_name || item.name || productNames[key] || `Product #${productId}`;
    const unitPrice = Number(item.unit_price ?? item.price ?? productPrices[key] ?? 0);
    const qty = Number(item.quantity ?? item.qty ?? 1);
    const lineSubtotal = unitPrice * qty;

    if (Number.isFinite(lineSubtotal)) {
      grandTotal += lineSubtotal;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${lineId}</td>
      <td>${productId}</td>
      <td>${name}</td>
      <td>${formatMoney(unitPrice)}</td>
      <td>
        <input type="number" min="1" value="${qty}" data-line-id="${lineId}" class="qty-input" />
        <button type="button" data-action="update" data-line-id="${lineId}">Update</button>
      </td>
      <td>${formatMoney(lineSubtotal)}</td>
      <td>
        <button type="button" data-action="remove" data-line-id="${lineId}">Remove</button>
      </td>
    `;
    tbody.appendChild(tr);
  }

  fixTotalLabel(grandTotal);
}

async function fetchAndRenderCart() {
  await loadCatalogMap();
  try {
    const res = await fetch('/api/cart', { credentials: 'same-origin' });
    if (res.ok) {
      const data = await res.json();
      const apiItems = getCartItemsFromResponse(data);
      if (apiItems.length > 0) {
        renderCart(apiItems);
        return;
      }
    }
  } catch (_) {}

  renderCart(loadLocalCart());
}

function addItemLocally(productId, quantity) {
  const key = String(productId);
  const existing = currentItems.find(
    (it) => String(it.product_id ?? it.productId) === key
  );

  if (existing) {
    const prevQty = Number(existing.quantity ?? existing.qty ?? 1);
    existing.quantity = prevQty + quantity;
  } else {
    currentItems.push({
      id: nextLineId++,
      product_id: productId,
      product_name: productNames[key] || `Product #${productId}`,
      unit_price: productPrices[key] ?? 0,
      quantity
    });
  }

  renderCart(currentItems);
}

async function handleAddItem(event) {
  if (event) event.preventDefault();

  const inputs = Array.from(document.querySelectorAll('input[type="number"], input:not([type])'));
  const productInput = document.querySelector('#product-id, [name="product_id"]') || inputs[0];
  const qtyInput = document.querySelector('#quantity, #qty, [name="quantity"], [name="qty"]') || inputs[1];

  const productId = Number(productInput ? productInput.value : 0);
  const quantity = Number(qtyInput ? qtyInput.value : 1);

  if (!productId || quantity < 1) return;

  try {
    const res = await fetch('/api/cart/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ product_id: productId, quantity })
    });

    if (res.ok) {
      await fetchAndRenderCart();
      return;
    }
  } catch (_) {}

  addItemLocally(productId, quantity);
}

async function handleTableClick(event) {
  const btn = event.target.closest('button[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const lineId = String(btn.dataset.lineId || '');
  if (!lineId) return;

  if (action === 'update') {
    const row = btn.closest('tr');
    const input = row ? row.querySelector('.qty-input') : null;
    const quantity = Number(input ? input.value : 1);
    if (quantity < 1) return;

    try {
      const res = await fetch(`/api/cart/items/${encodeURIComponent(lineId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ quantity })
      });
      if (res.ok) {
        await fetchAndRenderCart();
        return;
      }
    } catch (_) {}

    const target = currentItems.find(
      (it) => String(it.id ?? it.line_id ?? it.cart_item_id) === lineId
    );
    if (target) {
      target.quantity = quantity;
      renderCart(currentItems);
    }
  } else if (action === 'remove') {
    try {
      const res = await fetch(`/api/cart/items/${encodeURIComponent(lineId)}`, {
        method: 'DELETE',
        credentials: 'same-origin'
      });
      if (res.ok) {
        await fetchAndRenderCart();
        return;
      }
    } catch (_) {}

    const filtered = currentItems.filter(
      (it) => String(it.id ?? it.line_id ?? it.cart_item_id) !== lineId
    );
    renderCart(filtered);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await fetchAndRenderCart();

  const buttons = Array.from(document.querySelectorAll('button'));
  const addBtn =
    document.querySelector('#add-item-btn, #add-btn') ||
    buttons.find((b) => /add/i.test(b.textContent || ''));
  const refreshBtn =
    document.querySelector('#refresh-cart, #refresh-btn') ||
    buttons.find((b) => /refresh/i.test(b.textContent || ''));
  const tbody = document.querySelector('#cart-body, #cart-items, tbody');

  if (addBtn) {
    addBtn.addEventListener('click', handleAddItem);
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', fetchAndRenderCart);
  }

  if (tbody) {
    tbody.addEventListener('click', handleTableClick);
  }
});