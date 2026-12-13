<?php
declare(strict_types=1);

$rest = is_array($GLOBALS['__route'] ?? null)
    ? ($GLOBALS['__route']['rest'] ?? '')
    : ($GLOBALS['__route'] ?? '');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// 1. GET /categories
if ($method === 'GET' && $rest === '/categories') {
    $stmt = db()->query(
        "SELECT id, name FROM categories ORDER BY name ASC"
    );

    $categories = $stmt->fetchAll();

    send_json(200, ['data' => $categories]);
}

// 2. GET /products/{id}
if (
    $method === 'GET'
&& preg_match('#^/?(?:products/)?(\d+)$#', trim($rest), $matches)) {
    $productId = (int) $matches[1];

    $stmt = db()->prepare(
        "SELECT id, category_id, name, price, stock
         FROM products
         WHERE id = ?"
    );

    $stmt->execute([$productId]);
    $product = $stmt->fetch();

    if (!$product) {
        send_error(404, 'NOT_FOUND');
    }

    send_json(200, $product);
}

// 3. GET /products
if (
    $method === 'GET'
    && ($rest === '/products' || $rest === '' || $rest === '/')
) {
    $categoryId = $_GET['category_id'] ?? null;
    $search = $_GET['q'] ?? null;

    $sql = "SELECT id, category_id, name, price, stock
            FROM products
            WHERE 1=1";

    $params = [];

    if ($categoryId !== null && $categoryId !== '') {
        $sql .= " AND category_id = ?";
        $params[] = (int) $categoryId;
    }

    if ($search !== null && $search !== '') {
        $sql .= " AND LOWER(name) LIKE LOWER(?)";
        $params[] = '%' . $search . '%';
    }

    $sql .= " ORDER BY id DESC";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);

    $products = $stmt->fetchAll();

    send_json(200, ['data' => $products]);
}

// 4. Not found
send_error(404, 'NOT_FOUND');
