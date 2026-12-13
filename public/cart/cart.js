'use strict';

let productNames = {};

async function loadProductNames() {
  try {
    const res = await fetch('/api/catalog/products');
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.products || data.items || []);
    const map = {};
    for (const p of list) {
      if (p && p.id !== undefined) {
        map[String(p.id)] = p.name || p.title || '';
      }
    }
    productNames = map;
  } catch (_) {
    // Keep existing productNames fallback if catalog is unavailable
  }
}

function setStatus(message) {
  const el = document.getElementById('status-msg');
  if (el) el.textContent = message || '';
}

function renderCart(payload) {
  const tbody = document.getElementById('cart-items-body');
  const totalEl = document.getElementById('cart-total');
  if (!tbody || !totalEl) return;

  const items = Array.isArray(payload && payload.data) ? payload.data : [];
  const total = Number(payload && payload.total ? payload.total : 0);

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">Your cart is empty.</td></tr>';
    totalEl.textContent = total.toFixed(2);
    return;
  }

  tbody.innerHTML = items.map((item) => {
    const id = Number(item.id);
    const productId = Number(item.product_id);
    const productName = productNames[String(productId)] || 'Unknown product';
    const qty = Number(item.qty);
    const unitPrice = Number(item.unit_price);
    const subtotal = Number(item.subtotal);

    return `
      <tr data-line-id="${id}">
        <td>${escapeHtml(id)}</td>
        <td>${escapeHtml(productId)}</td>
        <td>${escapeHtml(productName)}</td>
        <td>$${escapeHtml(unitPrice.toFixed(2))}</td>
        <td>
          <input type="number" min="1" step="1" value="${escapeHtml(qty)}" id="qty-${id}" />
        </td>
        <td>$${escapeHtml(subtotal.toFixed(2))}</td>
        <td>
          <button type="button" id="update-btn-${id}" onclick="updateCartItem(${id})">Update</button>
          <button type="button" id="delete-btn-${id}" onclick="deleteCartItem(${id})">Remove</button>
        </td>
      </tr>
    `;
  }).join('');

  totalEl.textContent = total.toFixed(2);
}

async function handleApiResponse(res) {
  if (!res) return null;

  let text = '';
  let data = null;
  try {
    text = await res.text();
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = null;
  }

  if (res.status === 401) {
    showBanner('Authentication required (401). Please sign in first.');
    setStatus('401 Unauthorized');
    return null;
  }

  if (!res.ok) {
    const msg = (data && (data.error || data.message))
      ? `${data.error || ''} ${data.message || ''}`.trim()
      : (text || `HTTP_${res.status}`);
    setStatus(`Error (${res.status}): ${msg}`);
    return null;
  }

  hideBanner();
  return data;
}

async function loadCart() {
  setStatus('Loading cart...');
  const res = await apiFetch('/api/cart');
  const data = await handleApiResponse(res);
  if (!data) {
    setStatus('');
    return;
  }
  await loadProductNames();
  renderCart(data);
  setStatus('');
}

async function addCartItem() {
  const pidInput = document.getElementById('product-id-input');
  const qtyInput = document.getElementById('qty-input');
  const productId = Number(pidInput ? pidInput.value : 0);
  const qty = Number(qtyInput ? qtyInput.value : 0);

  if (!Number.isInteger(productId) || productId < 1) {
    setStatus('Please enter a valid Product ID (>= 1).');
    return;
  }
  if (!Number.isInteger(qty) || qty < 1) {
    setStatus('Quantity must be >= 1.');
    return;
  }

  setStatus('Adding item...');
  const res = await apiFetch('/api/cart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product_id: productId, qty }),
  });

  const data = await handleApiResponse(res);
  if (!data) return;

  if (pidInput) pidInput.value = '';
  if (qtyInput) qtyInput.value = '1';
  setStatus('Item added to cart.');
  await loadCart();
}

async function updateCartItem(lineId) {
  const row = document.querySelector(`tr[data-line-id="${lineId}"]`);
  const input = document.getElementById(`qty-${lineId}`) || (row ? row.querySelector('input[type="number"]') : null);
  const rawVal = input ? String(input.value).trim() : '';
  const qty = Number(rawVal);

  if (!rawVal || !Number.isInteger(qty) || qty < 1) {
    setStatus('Quantity must be >= 1.');
    return;
  }

  const btn = document.getElementById(`update-btn-${lineId}`);
  if (btn) btn.disabled = true;

  setStatus('Updating quantity...');
  try {
    const res = await apiFetch(`/api/cart/${lineId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qty }),
    });

    const data = await handleApiResponse(res);
    if (!data) return;

    setStatus('Quantity updated.');
    await loadCart();
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteCartItem(lineId) {
  const btn = document.getElementById(`delete-btn-${lineId}`);
  if (btn) btn.disabled = true;

  setStatus('Removing item...');
  try {
    const res = await apiFetch(`/api/cart/${lineId}`, {
      method: 'DELETE',
    });

    const data = await handleApiResponse(res);
    if (!data) return;

    setStatus('Item removed from cart.');
    await loadCart();
  } finally {
    if (btn) btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const addBtn = document.getElementById('add-item-btn');
  const refreshBtn = document.getElementById('refresh-cart-btn');

  if (addBtn) addBtn.addEventListener('click', addCartItem);
  if (refreshBtn) refreshBtn.addEventListener('click', loadCart);

  loadCart();
});