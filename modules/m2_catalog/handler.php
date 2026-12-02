<?php
declare(strict_types=1);

$rest = is_array($GLOBALS['__route__'] ?? null) ? ($GLOBALS['__route__']['rest'] ?? '') : ($GLOBALS['__route__'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// 1. GET /categories 
if ($method === 'GET' && $rest === '/categories') {
    $stmt = db()->query("SELECT id, name FROM categories ORDER BY name ASC");
    $categories = $stmt->fetchAll();
    send_json(['data' => $categories]);
}

// 2. GET /specifec products/{id} 
if ($method === 'GET' && preg_match('#^/products/(\d+)$#', $rest, $matches)) {
    $productId = (int)$matches[1];
    $stmt = db()->prepare("SELECT id, category_id, name, price, stock FROM products WHERE id = ?");
    $stmt->execute([$productId]);
    $product = $stmt->fetch();

    if (!$product) {
        send_error(404, 'NOT_FOUND', 'Product not found');
    }

    send_json($product);
}

// 3. GET /products 
if ($method === 'GET' && ($rest === '/products' || $rest === '' || $rest === '/')) {
    $categoryId = $_GET['category_id'] ?? null;
    $search = $_GET['q'] ?? null;

    $sql = "SELECT id, category_id, name, price, stock FROM products WHERE 1=1";
    $params = [];

    if ($categoryId !== null && $categoryId !== '') {
        $sql .= " AND category_id = ?";
        $params[] = (int)$categoryId;
    }

    if ($search !== null && $search !== '') {
        $sql .= " AND LOWER(name) LIKE LOWER(?)";
        $params[] = '%' . $search . '%';
    }

    $sql .= " ORDER BY id DESC";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $products = $stmt->fetchAll();

    send_json(['data' => $products]);
}

// Error msg
send_error(404, 'NOT_FOUND', ['module' => 'm2_catalog', 'rest' => $rest]);


