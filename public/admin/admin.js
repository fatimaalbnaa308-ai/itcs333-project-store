'use strict';

async function loadCategories() {
    const res = await apiFetch('/api/catalog/categories');

    if (!res) {
        console.error('apiFetch returned nothing for categories');
        return;
    }

    if (!res.ok) {
        console.error('Categories request failed, status:', res.status);
        showBanner('Unable to load categories.');
        return;
    }

    const body = await res.json();

    // Support both { data: [...] } and a plain array
    const categories = Array.isArray(body) ? body : (body.data || []);
    
    const select = document.getElementById('category');
    select.innerHTML = '<option value="">Select a category</option>';

    for (const category of categories) {
        const option = document.createElement('option');
        option.value = category.id;
        option.textContent = category.name;
        select.appendChild(option);
    }
}

async function loadAdminProducts() {
    const res = await apiFetch('/api/catalog/products');

    if (!res || !res.ok) return;

    const body = await res.json();
    const table = document.getElementById('products-table');

    table.innerHTML = '';

    for (const product of body.data) {
        const row = document.createElement('tr');

        row.innerHTML = `
            <td>${product.id}</td>
            <td>${escapeHtml(product.name)}</td>
            <td>${product.category_id}</td>
            <td>${Number(product.price).toFixed(2)}</td>
            <td>${product.stock}</td>
            <td>
                <button type="button" onclick="editProduct(${product.id})">Edit</button>
                <button type="button" onclick="deleteProduct(${product.id})">Delete</button>
            </td>
        `;

        table.appendChild(row);
    }
}

async function saveProduct(event) {
    event.preventDefault();

    const id = document.getElementById('product-id').value;

    const product = {
        category_id: Number(document.getElementById('category').value),
        name: document.getElementById('name').value.trim(),
        price: Number(document.getElementById('price').value),
        stock: Number(document.getElementById('stock').value)
    };

    const url = id ? `/api/admin/products/${id}` : '/api/admin/products';
    const method = id ? 'PUT' : 'POST';

    const res = await apiFetch(url, {
        method: method,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(product)
    });

    if (!res) return;

    const message = document.getElementById('product-message');

    if (!res.ok) {
        const body = await res.json();
        message.textContent = body.error || 'Operation failed';
        return;
    }

    message.textContent = id
        ? 'Product updated successfully'
        : 'Product added successfully';

    resetForm();
    await loadAdminProducts();
}

function resetForm() {
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    document.getElementById('save-button').textContent = 'Add Product';
}

async function editProduct(id) {
    const res = await apiFetch(`/api/catalog/products/${id}`);

    if (!res || !res.ok) return;

    const body = await res.json();
    // Works whether the API returns { data: {...} } or the product directly
    const product = body.data ?? body;

    document.getElementById('product-id').value = product.id;
    document.getElementById('name').value = product.name;
    document.getElementById('category').value = product.category_id;
    document.getElementById('price').value = product.price;
    document.getElementById('stock').value = product.stock;

    document.getElementById('save-button').textContent = 'Update Product';
}

async function deleteProduct(id) {
    if (!confirm('Are you sure you want to delete this product?')) {
        return;
    }

    const res = await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });

    if (!res) return;

    const message = document.getElementById('product-message');

    if (!res.ok) {
        const body = await res.json();
        message.textContent = body.error || 'Delete failed';
        return;
    }

    message.textContent = 'Product deleted successfully';

    resetForm();
    await loadAdminProducts();
}

async function loadSalesReport() {
    const res = await apiFetch('/api/admin/reports/sales');

    if (!res) return;

    if (!res.ok) {
        showBanner('Unable to load sales report.');
        return;
    }

    const body = await res.json();

    document.getElementById('revenue').textContent = Number(body.revenue).toFixed(2);

    const table = document.getElementById('sales-table');

    table.innerHTML = '';

    for (const order of body.data) {
        const row = document.createElement('tr');

        row.innerHTML = `
            <td>${order.order_id}</td>
            <td>${order.user_id}</td>
            <td>${Number(order.total).toFixed(2)}</td>
            <td>${escapeHtml(order.created_at)}</td>
        `;

        table.appendChild(row);
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('product-form').addEventListener('submit', saveProduct);
    document.getElementById('cancel-button').addEventListener('click', resetForm);
    document.getElementById('report-button').addEventListener('click', loadSalesReport);

    await loadCategories();
    await loadAdminProducts();
});