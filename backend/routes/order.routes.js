const express = require('express');

const db = require('../database/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const { createOrder } = require('../services/order.service');

const {
    listAllOrders,
    updateOrderStatus
} = require('../services/order-admin.service');

const {
    createOrderWhatsAppLink
} = require('../services/whatsapp.service');

const router = express.Router();

router.use(requireAuth);

const ORDER_ERRORS = {
    INVALID_USER: 400,
    INVALID_ORDER_DATA: 400,
    INVALID_PRODUCT: 400,
    INVALID_PLAYER_DATA: 400,
    INVALID_PAYMENT_METHOD: 400,
    INVALID_IDEMPOTENCY_KEY: 400,
    IDEMPOTENCY_CONFLICT: 409,
    PRODUCT_NOT_AVAILABLE: 404,
    INVALID_PRODUCT_PRICE: 400,
    PAYMENT_METHOD_NOT_AVAILABLE: 400,
    PAYMENT_METHOD_NOT_CONFIGURED: 503
};

const ADMIN_ORDER_ERRORS = {
    INVALID_ORDER_ID: 400,
    INVALID_ADMIN: 401,
    INVALID_ORDER_STATUS: 400,
    INVALID_ORDER_NOTE: 400,
    INVALID_CURRENT_STATUS: 409,
    INVALID_STATUS_TRANSITION: 409,
    ORDER_NOT_FOUND: 404
};

/* =========================
   CUSTOMER: CREATE ORDER
========================= */

router.post('/', (req, res) => {
    try {
        const result = createOrder(req.user.id, req.body);

        return res.status(result.duplicate ? 200 : 201).json({
            success: true,
            duplicate: result.duplicate,
            order: {
                id: result.order.id,
                order_number: result.order.order_number,
                product_name: result.order.product_name_snapshot,
                amount: result.order.amount,
                currency: result.order.currency,
                status: result.order.status,
                payment_method: result.order.payment_method_name_snapshot,
                created_at: result.order.created_at
            }
        });
    } catch (error) {
        const status = ORDER_ERRORS[error.message] || 500;

        return res.status(status).json({
            success: false,
            error: ORDER_ERRORS[error.message]
                ? error.message
                : 'ORDER_CREATION_FAILED'
        });
    }
});

/* =========================
   CUSTOMER: LIST MY ORDERS
========================= */

router.get('/', (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT
                id,
                order_number,
                product_name_snapshot AS product_name,
                amount,
                currency,
                status,
                payment_method_name_snapshot AS payment_method,
                created_at
            FROM orders
            WHERE user_id = ?
            ORDER BY id DESC
            LIMIT 100
        `).all(req.user.id);

        return res.json({
            success: true,
            orders
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'ORDERS_FETCH_FAILED'
        });
    }
});

/* =========================
   ADMIN: LIST ALL ORDERS
========================= */

router.get('/admin/all', requireAdmin, (req, res) => {
    try {
        const orders = listAllOrders();

        return res.json({
            success: true,
            total: orders.length,
            orders
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'ADMIN_ORDERS_FETCH_FAILED'
        });
    }
});

/* =========================
   ADMIN: UPDATE ORDER STATUS
========================= */

router.patch('/admin/:id/status', requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);

    try {
        if (!req.body || typeof req.body !== 'object' ||
            Array.isArray(req.body)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_ORDER_DATA'
            });
        }

        const order = updateOrderStatus(
            orderId,
            req.body.status,
            req.user.id,
            req.body.note
        );

        return res.json({
            success: true,
            order
        });
    } catch (error) {
        const status = ADMIN_ORDER_ERRORS[error.message] || 500;

        return res.status(status).json({
            success: false,
            error: ADMIN_ORDER_ERRORS[error.message]
                ? error.message
                : 'ADMIN_ORDER_UPDATE_FAILED'
        });
    }
});

/* =========================
   CUSTOMER: ORDER DETAILS
========================= */

router.get('/:id', (req, res) => {
    const orderId = Number(req.params.id);

    if (!Number.isSafeInteger(orderId) || orderId < 1) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ORDER_ID'
        });
    }

    try {
        const order = db.prepare(`
            SELECT
                id,
                order_number,
                product_name_snapshot,
                product_name_snapshot AS product_name,
                player_id,
                zone_id,
                amount,
                currency,
                status,
                payment_method_name_snapshot,
                payment_method_name_snapshot AS payment_method,
                payment_details_snapshot AS payment_details,
                payment_instructions_snapshot AS payment_instructions,
                created_at,
                payment_confirmed_at,
                completed_at
            FROM orders
            WHERE id = ? AND user_id = ?
        `).get(orderId, req.user.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                error: 'ORDER_NOT_FOUND'
            });
        }

        const whatsappUrl = createOrderWhatsAppLink(order);

        return res.json({
            success: true,
            order: {
                id: order.id,
                order_number: order.order_number,
                product_name: order.product_name,
                player_id: order.player_id,
                zone_id: order.zone_id,
                amount: order.amount,
                currency: order.currency,
                status: order.status,
                payment_method: order.payment_method,
                payment_details: order.payment_details,
                payment_instructions: order.payment_instructions,
                created_at: order.created_at,
                payment_confirmed_at: order.payment_confirmed_at,
                completed_at: order.completed_at,
                whatsapp_url: whatsappUrl
            }
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'ORDER_FETCH_FAILED'
        });
    }
});

module.exports = router;
