const db = require('../database/database');

const ALLOWED_TRANSITIONS = {
    awaiting_payment: ['paid', 'failed', 'cancelled'],
    paid: ['processing', 'refunded', 'failed'],
    processing: ['completed', 'refunded', 'failed'],
    completed: [],
    failed: [],
    cancelled: [],
    refunded: []
};

function listAllOrders() {
    return db.prepare(`
        SELECT
            o.id,
            o.order_number,
            o.user_id,
            u.email,
            o.product_name_snapshot AS product_name,
            o.player_id,
            o.zone_id,
            o.amount,
            o.currency,
            o.status,
            o.payment_method_name_snapshot AS payment_method,
            o.created_at,
            o.payment_confirmed_at,
            o.completed_at
        FROM orders o
        JOIN users u ON u.id = o.user_id
        ORDER BY o.id DESC
        LIMIT 200
    `).all();
}

function updateOrderStatus(orderId, newStatus, adminId, note) {
    if (!Number.isSafeInteger(orderId) || orderId < 1) {
        throw new Error('INVALID_ORDER_ID');
    }

    if (!Number.isSafeInteger(adminId) || adminId < 1) {
        throw new Error('INVALID_ADMIN');
    }

    if (
        typeof newStatus !== 'string' ||
        !Object.prototype.hasOwnProperty.call(
            ALLOWED_TRANSITIONS,
            newStatus
        )
    ) {
        throw new Error('INVALID_ORDER_STATUS');
    }

    if (note !== undefined && (
        typeof note !== 'string' || note.trim().length > 500
    )) {
        throw new Error('INVALID_ORDER_NOTE');
    }

    const cleanNote = note ? note.trim() : null;

    const transaction = db.transaction(() => {
        const order = db.prepare(`
            SELECT id, status
            FROM orders
            WHERE id = ?
        `).get(orderId);

        if (!order) {
            throw new Error('ORDER_NOT_FOUND');
        }

        if (!ALLOWED_TRANSITIONS[order.status]) {
            throw new Error('INVALID_CURRENT_STATUS');
        }

        if (!ALLOWED_TRANSITIONS[order.status].includes(newStatus)) {
            throw new Error('INVALID_STATUS_TRANSITION');
        }

        const now = new Date().toISOString();

        db.prepare(`
            UPDATE orders
            SET status = ?,
                payment_confirmed_at = CASE
                    WHEN ? = 'paid' THEN ?
                    ELSE payment_confirmed_at
                END,
                completed_at = CASE
                    WHEN ? = 'completed' THEN ?
                    ELSE completed_at
                END
            WHERE id = ?
        `).run(
            newStatus,
            newStatus,
            now,
            newStatus,
            now,
            orderId
        );

        db.prepare(`
            INSERT INTO order_logs (
                order_id,
                status,
                note,
                actor_type,
                actor_id
            )
            VALUES (?, ?, ?, 'admin', ?)
        `).run(
            orderId,
            newStatus,
            cleanNote || `Status changed from ${order.status} to ${newStatus}`,
            adminId
        );

        return db.prepare(`
            SELECT
                id,
                order_number,
                status,
                payment_confirmed_at,
                completed_at
            FROM orders
            WHERE id = ?
        `).get(orderId);
    });

    return transaction();
}

module.exports = {
    listAllOrders,
    updateOrderStatus
};
