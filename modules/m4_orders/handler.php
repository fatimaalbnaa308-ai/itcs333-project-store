<?php
declare(strict_types=1);



$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();


function m4_require_user(): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }

    return (int) $_SESSION['user_id'];
}


function m4_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}


function m4_order_with_items(PDO $pdo, array $order): array
{
    $stmt = $pdo->prepare(
        'SELECT product_id, qty, unit_price
         FROM order_items
         WHERE order_id = ?
         ORDER BY id'
    );

    $stmt->execute([(int) $order['id']]);

    $items = array_map(
        fn($item) => [
            'product_id' => (int) $item['product_id'],
            'qty' => (int) $item['qty'],
            'unit_price' => (float) $item['unit_price'],
        ],
        $stmt->fetchAll()
    );

    return [
        'id' => (int) $order['id'],
        'user_id' => (int) $order['user_id'],
        'total' => (float) $order['total'],
        'created_at' => $order['created_at'],
        'items' => $items,
    ];
}


switch (true) {

    
    case $method === 'POST' && $rest === '': {

        $uid = m4_require_user();

        $pdo->beginTransaction();

        try {

            $cart = $pdo->prepare(
                'SELECT c.product_id, c.qty, p.price, p.stock
                 FROM cart_items c
                 JOIN products p ON p.id = c.product_id
                 WHERE c.user_id = ?
                 ORDER BY c.id'
            );

            $cart->execute([$uid]);
            $lines = $cart->fetchAll();

            if (!$lines) {
                $pdo->rollBack();
                send_error(400, 'CART_EMPTY');
            }

            foreach ($lines as $line) {

                if (
                    (int) $line['qty'] < 1 ||
                    (int) $line['qty'] > (int) $line['stock']
                ) {
                    $productId = (int) $line['product_id'];

                    $pdo->rollBack();

                    send_error(
                        409,
                        'INSUFFICIENT_STOCK',
                        ['product_id' => $productId]
                    );
                }
            }

            $total = 0.0;

            foreach ($lines as $line) {
                $total +=
                    (float) $line['price'] * (int) $line['qty'];
            }

            $total = round($total, 2);

            $createdAt = m4_now();

            $orderId = db_insert_and_get_id(
                $pdo,
                'orders',
                [
                    'user_id' => $uid,
                    'total' => $total,
                    'created_at' => $createdAt,
                ]
            );

            $insertItem = $pdo->prepare(
                'INSERT INTO order_items
                 (order_id, product_id, qty, unit_price)
                 VALUES (?, ?, ?, ?)'
            );

            $updateStock = $pdo->prepare(
                'UPDATE products
                 SET stock = stock - ?
                 WHERE id = ? AND stock >= ?'
            );

            foreach ($lines as $line) {

                $productId = (int) $line['product_id'];
                $qty = (int) $line['qty'];
                $price = (float) $line['price'];

                $updateStock->execute([
                    $qty,
                    $productId,
                    $qty
                ]);

                if ($updateStock->rowCount() !== 1) {
                    $pdo->rollBack();

                    send_error(
                        409,
                        'INSUFFICIENT_STOCK',
                        ['product_id' => $productId]
                    );
                }

                $insertItem->execute([
                    $orderId,
                    $productId,
                    $qty,
                    $price
                ]);
            }

            $deleteCart = $pdo->prepare(
                'DELETE FROM cart_items WHERE user_id = ?'
            );

            $deleteCart->execute([$uid]);

            $pdo->commit();

            $order = [
                'id' => $orderId,
                'user_id' => $uid,
                'total' => $total,
                'created_at' => $createdAt,
            ];

            send_json(
                201,
                m4_order_with_items($pdo, $order)
            );

        } catch (Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            send_error(500, 'INTERNAL_ERROR');
        }
    }


   

    case $method === 'GET' && $rest === '': {

        $uid = m4_require_user();

        $stmt = $pdo->prepare(
            'SELECT id, total, created_at
             FROM orders
             WHERE user_id = ?
             ORDER BY id'
        );

        $stmt->execute([$uid]);

        $orders = array_map(
            fn($order) => [
                'id' => (int) $order['id'],
                'total' => (float) $order['total'],
                'created_at' => $order['created_at'],
            ],
            $stmt->fetchAll()
        );

        send_json(200, [
            'data' => $orders
        ]);
    }


    

    case $method === 'GET' &&
         preg_match('#^/(\d+)$#', $rest, $matches): {

        $uid = m4_require_user();

        $orderId = param_id($matches[1]);

        if ($orderId === null) {
            send_error(404, 'NOT_FOUND');
        }

        $stmt = $pdo->prepare(
            'SELECT id, user_id, total, created_at
             FROM orders
             WHERE id = ?'
        );

        $stmt->execute([$orderId]);

        $order = $stmt->fetch();

        if (!$order) {
            send_error(404, 'NOT_FOUND');
        }

        $adminStmt = $pdo->prepare(
            'SELECT is_admin
             FROM users
             WHERE id = ?'
        );

        $adminStmt->execute([$uid]);

        $user = $adminStmt->fetch();

        $isAdmin = (int) ($user['is_admin'] ?? 0) === 1;

        if ((int) $order['user_id'] !== $uid && !$isAdmin) {
            send_error(403, 'FORBIDDEN');
        }

        send_json(
            200,
            m4_order_with_items($pdo, $order)
        );
    }


    

    default:
        send_error(404, 'NOT_FOUND');
}
