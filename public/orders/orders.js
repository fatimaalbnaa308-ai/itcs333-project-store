'use strict';

function setOrderStatus(message) {
  const box = document.getElementById('status-msg');
  if (!box) return;
  if (!message) {
    box.textContent = '';
    box.style.display = 'none';
    return;
  }
  box.textContent = message;
  box.style.display = 'block';
}

function renderOrdersList(orders) {
  const tbody = document.getElementById('orders-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!Array.isArray(orders) || orders.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No orders found</td></tr>';
    return;
  }

  for (const order of orders) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(order.id)}</td>
      <td>$${Number(order.total ?? 0).toFixed(2)}</td>
      <td>${escapeHtml(order.created_at ?? '')}</td>
      <td><button type="button" class="view-order-btn" data-order-id="${escapeHtml(order.id)}">View</button></td>
    `;
    tbody.appendChild(tr);
  }
}

function renderOrderDetail(order) {
  const box = document.getElementById('order-details');
  const tbody = document.getElementById('order-items-body');
  if (!box || !tbody) return;

  document.getElementById('detail-id').textContent = order.id ?? '';
  document.getElementById('detail-total').textContent = Number(order.total ?? 0).toFixed(2);
  document.getElementById('detail-created').textContent = order.created_at ?? '';

  tbody.innerHTML = '';
  const items = Array.isArray(order.items) ? order.items : [];

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No items</td></tr>';
  } else {
    for (const item of items) {
      const qty = Number(item.qty ?? 0);
      const unitPrice = Number(item.unit_price ?? 0);
      const subtotal = qty * unitPrice;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(item.product_id)}</td>
        <td>${escapeHtml(qty)}</td>
        <td>$${unitPrice.toFixed(2)}</td>
        <td>$${subtotal.toFixed(2)}</td>
      `;
      tbody.appendChild(tr);
    }
  }

  box.style.display = 'block';
}

async function fetchOrders() {
  hideBanner();
  const res = await apiFetch('/api/orders', { credentials: 'same-origin' });
  if (!res) return;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    renderOrdersList([]);
    showBanner(data.error || `Failed to load orders (${res.status}).`);
    return;
  }

  renderOrdersList(data.data || []);
}

async function fetchOrderDetail(orderId) {
  hideBanner();
  const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}`, {
    credentials: 'same-origin'
  });
  if (!res) return;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showBanner(data.error || `Failed to load order details (${res.status}).`);
    return;
  }

  renderOrderDetail(data);
}

async function createOrderFromCart() {
  hideBanner();
  setOrderStatus('');

  const res = await apiFetch('/api/orders', {
    method: 'POST',
    credentials: 'same-origin'
  });
  if (!res) return;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error || `HTTP_${res.status}`;
    if (code === 'CART_EMPTY') {
      showBanner('Cart is empty in database. Add items while logged in before placing an order.');
    } else if (code === 'INSUFFICIENT_STOCK') {
      const pid = data.product_id ? ` (Product #${data.product_id})` : '';
      showBanner(`Insufficient stock${pid}.`);
    } else if (code === 'AUTH_REQUIRED' || res.status === 401) {
      showBanner('Please log in first to place an order.');
    } else {
      showBanner(`Order creation failed: ${code}`);
    }
    return;
  }

  try {
    localStorage.removeItem('itcs333_local_cart_items');
  } catch (_) {}

  setOrderStatus(`Order #${data.id} placed successfully.`);
  renderOrderDetail(data);
  await fetchOrders();
}

document.addEventListener('DOMContentLoaded', () => {
  fetchOrders();

  const refreshBtn = document.getElementById('refresh-orders-btn');
  const placeBtn = document.getElementById('place-order-btn');
  const tbody = document.getElementById('orders-body');

  if (refreshBtn) refreshBtn.addEventListener('click', fetchOrders);
  if (placeBtn) placeBtn.addEventListener('click', createOrderFromCart);
  if (tbody) {
    tbody.addEventListener('click', (event) => {
      const btn = event.target.closest('.view-order-btn');
      if (!btn) return;
      const orderId = btn.dataset.orderId;
      if (orderId) fetchOrderDetail(orderId);
    });
  }
});
