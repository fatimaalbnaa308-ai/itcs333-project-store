async function loadProductNames() {
  try {
    const res = await fetch('/api/catalog/products');
    if (!res.ok) return {};
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.data || data.products || data.items || []);[cite: 9]
    const map = {};
    for (const p of list) {
      if (p && p.id != null) {
        map[String(p.id)] = p.name || p.title || `Product #${p.id}`;
      }
    }
    return map;
  } catch (err) {
    return {};
  }
}