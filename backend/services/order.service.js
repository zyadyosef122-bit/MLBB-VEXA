const crypto = require('crypto');
const db = require('../database/database');

const ALLOWED_PAYMENT_METHODS = [
    'vodafone_cash',
    'instapay',
    'fawry'
];

function validateText(value, maxLength) {
    if (typeof value !== 'string') return null;

    const text = value.trim();

    if (
        text.length < 1 ||
        text.length > maxLength ||
        !/^[a-zA-Z0-9_-]+$/.test(text)
    ) {
        return null;
    }

    return text;
}

function generateOrderNumber() {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = crypto.randomBytes(5).toString('hex').toUpperCase();

    return `VEXA-${date}-${random}`;
}

function createOrder(userId, data) {
    if (!Number.isSafeInteger(userId) || userId < 1) {
        throw new Error('INVALID_USER');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('INVALID_ORDER_DATA');
    }

    const productId = Number(data.product_id);

    if (!Number.isSafeInteger(productId) || productId < 1) {
        throw new Error('INVALID_PRODUCT');
    }

    const playerId = validateText(data.player_id, 32);
    const zoneId = validateText(data.zone_id, 32);

    if (!playerId || !zoneId) {
        throw new Error('INVALID_PLAYER_DATA');
    }

    const paymentCode = String(data.payment_method_code || '');

    if (!ALLOWED_PAYMENT_METHODS.includes(paymentCode)) {
        throw new Error('INVALID_PAYMENT_METHOD');
    }

    const idempotencyKey = String(data.idempotency_key || '');

    if (!/^[a-zA-Z0-9._:-]{16,128}$/.test(idempotencyKey)) {
        throw new Error('INVALID_IDEMPOTENCY_KEY');
    }

    const transaction = db.transaction(() => {
        const existing = db.prepare(`
            SELECT *
            FROM orders
            WHERE idempotency_key = ?
        `).get(idempotencyKey);

        if (existing) {
            if (existing.user_id !== userId) {
                throw new Error('IDEMPOTENCY_CONFLICT');
            }

            return {
                order: existing,
                duplicate: true
            };
        }

        const product = db.prepare(`
            SELECT id, sku, name, price_minor, currency
            FROM products
            WHERE id = ? AND active = 1
        `).get(productId);

        if (!product) {
            throw new Error('PRODUCT_NOT_AVAILABLE');
        }

        if (
            !Number.isSafeInteger(product.price_minor) ||
            product.price_minor < 0
        ) {
            throw new Error('INVALID_PRODUCT_PRICE');
        }

        const paymentMethod = db.prepare(`
            SELECT code, name, payment_details, instructions
            FROM payment_methods
            WHERE code = ? AND active = 1
        `).get(paymentCode);

        if (!paymentMethod) {
            throw new Error('PAYMENT_METHOD_NOT_AVAILABLE');
        }

        if (!paymentMethod.payment_details.trim()) {
            throw new Error('PAYMENT_METHOD_NOT_CONFIGURED');
        }

        const orderNumber = generateOrderNumber();

        const result = db.prepare(`
            INSERT INTO orders (
                user_id,
                product_id,
                player_id,
                zone_id,
                amount,
                status,
                product_name_snapshot,
                unit_price_minor,
                currency,
                idempotency_key,
                order_number,
                payment_method_code,
                payment_method_name_snapshot,
                payment_details_snapshot,
                payment_instructions_snapshot
            ) VALUES (?, ?, ?, ?, ?, 'awaiting_payment',
                      ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            userId,
            product.id,
            playerId,
            zoneId,
            product.price_minor / 100,
            product.name,
            product.price_minor,
            product.currency,
            idempotencyKey,
            orderNumber,
            paymentMethod.code,
            paymentMethod.name,
            paymentMethod.payment_details,
            paymentMethod.instructions
        );

        const orderId = Number(result.lastInsertRowid);

        db.prepare(`
            INSERT INTO order_logs (
                order_id,
                status,
                note,
                actor_type,
                actor_id
            ) VALUES (?, 'awaiting_payment', ?, 'user', ?)
        `).run(
            orderId,
            'Order created. Awaiting payment verification.',
            userId
        );

        const order = db.prepare(`
            SELECT *
            FROM orders
            WHERE id = ?
        `).get(orderId);

        return {
            order,
            duplicate: false
        };
    });

    return transaction();
}

module.exports = {
    createOrder
};
