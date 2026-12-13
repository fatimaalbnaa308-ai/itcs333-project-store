<?php
declare(strict_types=1);

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();

function m3_require_user(): int
{
    if (!empty($_SESSION['user_id'])) {
        return (int) $_SESSION['user_id'];
    }
    send_error(401, 'UNAUTHORIZED');
}

function m3_parse_positive_int($value): ?int
{
    if (is_int($value)) {
        return $value > 0 ? $value : null;
    }
    if (is_string($value)) {
        $trimmed = trim($value);
        if ($trimmed === '' || !ctype_digit($trimmed)) {
            return null;
        }
        $num = (int) $trimmed;
        return $num > 0 ? $num : null;
    }
    return null;
}

function m3_format_line(array $row): array
{
    $unitPrice = (float) $row['price'];
    $qty = (int) $row['qty'];

    return [
        'id' => (int) $row['id'],
        'product_id' => (int) $row['product_id'],
        'qty' => $qty,
        'quantity' => $qty,
        'unit_price' => $unitPrice,
        'subtotal' => round($unitPrice * $qty, 2),
    ];
}

switch (true) {
    case $method === 'GET' && ($rest === '' || $rest === '/items'): {
        $userId = m3_require_user();

        $stmt = $pdo->prepare(
            'SELECT c.id, c.product_id, c.qty, p.price
             FROM cart_items c
             JOIN products p ON p.id = c.product_id
             WHERE c.user_id = ?
             ORDER BY c.id'
        );
        $stmt->execute([$userId]);
        $lines = array_map('m3_format_line', $stmt->fetchAll());
        $total = round(array_sum(array_column($lines, 'subtotal')), 2);

        send_json(200, ['data' => $lines, 'items' => $lines, 'total' => $total]);
    }

    case $method === 'POST' && ($rest === '' || $rest === '/items'): {
        $userId = m3_require_user();
        $body = json_body();

        $productId = m3_parse_positive_int($body['product_id'] ?? null);
        $rawQty = $body['qty'] ?? ($body['quantity'] ?? null);
        $qty = m3_parse_positive_int($rawQty);

        if ($productId === null) {
            send_error(422, 'VALIDATION', ['fields' => ['product_id' => 'required']]);
        }
        if ($qty === null) {
            send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
        }

        $prodStmt = $pdo->prepare('SELECT id, price FROM products WHERE id = ?');
        $prodStmt->execute([$productId]);
        $product = $prodStmt->fetch();

        if (!$product) {
            send_error(404, 'PRODUCT_NOT_FOUND');
        }

        $existingStmt = $pdo->prepare(
            'SELECT id, qty FROM cart_items WHERE user_id = ? AND product_id = ?'
        );
        $existingStmt->execute([$userId, $productId]);
        $existing = $existingStmt->fetch();

        if ($existing) {
            $newQty = (int) $existing['qty'] + $qty;
            $itemId = (int) $existing['id'];
            $upd = $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?');
            $upd->execute([$newQty, $itemId, $userId]);

            send_json(201, m3_format_line([
                'id' => $itemId,
                'product_id' => $productId,
                'qty' => $newQty,
                'price' => $product['price'],
            ]));
        }

        $itemId = db_insert_and_get_id($pdo, 'cart_items', [
            'user_id' => $userId,
            'product_id' => $productId,
            'qty' => $qty,
        ]);

        send_json(201, m3_format_line([
            'id' => $itemId,
            'product_id' => $productId,
            'qty' => $qty,
            'price' => $product['price'],
        ]));
    }

    case $method === 'PATCH' && preg_match('#^/(?:items/)?(\d+)$#', $rest, $matches): {
        $userId = m3_require_user();
        $itemId = (int) $matches[1];
        $body = json_body();
        $rawQty = $body['qty'] ?? ($body['quantity'] ?? null);
        $qty = m3_parse_positive_int($rawQty);

        if ($qty === null) {
            send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
        }

        $stmt = $pdo->prepare(
            'SELECT c.id, c.product_id, p.price
             FROM cart_items c
             JOIN products p ON p.id = c.product_id
             WHERE c.id = ? AND c.user_id = ?'
        );
        $stmt->execute([$itemId, $userId]);
        $row = $stmt->fetch();

        if (!$row) {
            send_error(404, 'NOT_FOUND');
        }

        $upd = $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?');
        $upd->execute([$qty, $itemId, $userId]);

        send_json(200, m3_format_line([
            'id' => $itemId,
            'product_id' => $row['product_id'],
            'qty' => $qty,
            'price' => $row['price'],
        ]));
    }

    case $method === 'DELETE' && preg_match('#^/(?:items/)?(\d+)$#', $rest, $matches): {
        $userId = m3_require_user();
        $itemId = (int) $matches[1];

        $stmt = $pdo->prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?');
        $stmt->execute([$itemId, $userId]);

        if ($stmt->rowCount() === 0) {
            send_error(404, 'NOT_FOUND');
        }

        send_json(200, ['deleted' => true]);
    }

    default:
        send_error(404, 'NOT_FOUND');
}