<?php
declare(strict_types=1);
 
$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();
 
 
function m5_require_admin(PDO $pdo): int
{
    if (empty($_SESSION['user_id'])) { send_error(401, 'AUTH_REQUIRED');}
 
    $user_id = (int) $_SESSION['user_id'];
 
    $stmt = $pdo->prepare( 'SELECT is_admin FROM users WHERE id = ?');
 
    $stmt->execute([$user_id]);
    $user = $stmt->fetch();
 
    if (!$user || (int) $user['is_admin'] !== 1) {
        send_error(403, 'FORBIDDEN');
    }
 
    return $user_id;
}
 
 
function m5_validate_product(array $body): array
{
    $fields = [];
 
    if (trim($body['name'] ?? '') === '') {
        $fields['name'] = 'required';
    }
 
    if (!isset($body['price']) || !is_numeric($body['price']) || $body['price'] < 0) {
        $fields['price'] = 'must be >= 0';
    }
 
    if (isset($body['stock']) && (!is_numeric($body['stock']) || $body['stock'] < 0)) {
        $fields['stock'] = 'must be >= 0';
    }
 
    if (empty($body['category_id']) || !is_numeric($body['category_id'])) {
        $fields['category_id'] = 'required';
    }
 
    return $fields;
}
 
 
function m5_log_action(PDO $pdo, int $admin_id, string $action): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO admin_log (admin_id, action, created_at)
         VALUES (?, ?, ?)'
    );
 
    $stmt->execute([$admin_id,$action,gmdate('Y-m-d H:i:s')]);
}
 
 
if ($method === 'POST' && $rest === '/products') {
    $admin_id = m5_require_admin($pdo);
 
    $body = json_body();
    $fields = m5_validate_product($body);
 
    if (!empty($fields)) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }
 
    $product = [
        'category_id' => (int) $body['category_id'],
        'name' => trim($body['name']),
        'price' => (float) $body['price'],
        'stock' => (int) ($body['stock'] ?? 0)
    ];
 
    $id = db_insert_and_get_id($pdo, 'products', $product);
 
    $product['id'] = $id;
 
    m5_log_action($pdo, $admin_id, "CREATE_PRODUCT: $id");
 
    send_json(201, $product);
}
 
 
if ($method === 'PUT' && preg_match('#^/products/(\d+)$#', $rest, $matches)) {
 
    $admin_id = m5_require_admin($pdo);
 
    $id = (int) $matches[1];
 
    $stmt = $pdo->prepare('SELECT id FROM products WHERE id = ?');
 
    $stmt->execute([$id]);
 
    if (!$stmt->fetch()) {send_error(404, 'NOT_FOUND');}
 
    $body = json_body();
    $fields = m5_validate_product($body);
 
    if (!empty($fields)) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }
 
    $product = [
        'id' => $id,
        'category_id' => (int) $body['category_id'],
        'name' => trim($body['name']),
        'price' => (float) $body['price'],
        'stock' => (int) ($body['stock'] ?? 0)
    ];
 
    $stmt = $pdo->prepare(
        'UPDATE products
         SET category_id = ?, name = ?, price = ?, stock = ?
         WHERE id = ?'
    );
 
    $stmt->execute([
        $product['category_id'],
        $product['name'],
        $product['price'],
        $product['stock'],
        $id
    ]);
 
    m5_log_action($pdo, $admin_id, "UPDATE_PRODUCT: $id");
 
    send_json(200, $product);
}
 
 
if ($method === 'DELETE' && preg_match('#^/products/(\d+)$#', $rest, $matches)) {
 
    $admin_id = m5_require_admin($pdo);
 
    $id = (int) $matches[1];
 
    $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
 
    $stmt->execute([$id]);
 
    if ($stmt->rowCount() === 0) {send_error(404, 'NOT_FOUND');}
 
    m5_log_action($pdo, $admin_id, "DELETE_PRODUCT: $id");
 
    send_json(200, ['deleted' => true]);
}
 
 
if ($method === 'GET' && $rest === '/reports/sales') {
    m5_require_admin($pdo);
 
    $stmt = $pdo->query(
        'SELECT order_id, user_id, total, created_at
         FROM v_sales ORDER BY order_id'
    );
 
    $data = $stmt->fetchAll();
 
    foreach ($data as &$row) {
        $row['order_id'] = (int) $row['order_id'];
        $row['user_id'] = (int) $row['user_id'];
        $row['total'] = (float) $row['total'];
    }
 
    unset($row);
 
    $revenue = round(array_sum(array_column($data, 'total')), 2);
 
    send_json(200, ['data' => $data,'revenue' => $revenue]);
}
 
 
send_error(404, 'NOT_FOUND');