'use strict';

let productNames = {};
let productPrices = {};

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
  } catch (err) {
    console.error('Failed to load catalog products:', err);
  }
}

async function loadProductNames() {
  await loadCatalogMap();
  return productNames;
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

function renderCart(items) {
  const tbody = document.querySelector('#cart-body, #cart-items, tbody');
  const totalEl = document.querySelector('#cart-total, #total-price, .cart-total');

  if (!tbody) return;
  tbody.innerHTML = '';

  let grandTotal = 0;

  if (!items.length) {
    tbody.innerHTML = '<tr><td colspan="7">Cart is empty</td></tr>';
    if (totalEl) totalEl.textContent = formatMoney(0);
    return;
  }

  for (const item of items) {
    const lineId = item.id ?? item.line_id ?? item.cart_item_id ?? '';
    const productId = item.product_id ?? item.productId ?? '';
    const key = String(productId);
    const name = item.product_name || item.name || productNames[key] || `Product #${productId}`;
    const unitPrice = Number(item.unit_price ?? item.price ?? productPrices[key] ?? 0);
    const qty = Number(item.quantity ?? item.qty ?? 1);
    const lineSubtotal = Number(item.subtotal ?? (unitPrice * qty));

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

  if (totalEl) {
    totalEl.textContent = formatMoney(grandTotal);
  }
}

async function fetchAndRenderCart() {
  try {
    const res = await fetch('/api/cart', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    renderCart(getCartItemsFromResponse(data));
  } catch (err) {
    console.error('Failed to load cart:', err);
  }
}

async function handleAddItem(event) {
  event.preventDefault();

  const productInput = document.querySelector('#product-id, [name="product_id"], input[placeholder*="Product"]');
  const qtyInput = document.querySelector('#quantity, #qty, [name="quantity"], [name="qty"]');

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
    }
  } catch (err) {
    console.error('Failed to add item:', err);
  }
}

async function handleTableClick(event) {
  const btn = event.target.closest('button[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const lineId = btn.dataset.lineId;
  if (!lineId) return;

  try {
    if (action === 'update') {
      const row = btn.closest('tr');
      const input = row ? row.querySelector('.qty-input') : null;
      const quantity = Number(input ? input.value : 1);
      if (quantity < 1) return;

      const res = await fetch(`/api/cart/items/${encodeURIComponent(lineId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ quantity })
      });

      if (res.ok) {
        await fetchAndRenderCart();
      }
    } else if (action === 'remove') {
      const res = await fetch(`/api/cart/items/${encodeURIComponent(lineId)}`, {
        method: 'DELETE',
        credentials: 'same-origin'
      });

      if (res.ok) {
        await fetchAndRenderCart();
      }
    }
  } catch (err) {
    console.error('Cart action failed:', err);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadCatalogMap();
  await fetchAndRenderCart();

  const addForm = document.querySelector('#add-item-form, form.add-to-cart');
  const addBtn = document.querySelector('#add-item-btn, button[type="submit"]');
  const refreshBtn = document.querySelector('#refresh-cart, #refresh-btn');
  const tbody = document.querySelector('#cart-body, #cart-items, tbody');

  if (addForm) {
    addForm.addEventListener('submit', handleAddItem);
  } else if (addBtn) {
    addBtn.addEventListener('click', handleAddItem);
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', fetchAndRenderCart);
  }

  if (tbody) {
    tbody.addEventListener('click', handleTableClick);
  }
});