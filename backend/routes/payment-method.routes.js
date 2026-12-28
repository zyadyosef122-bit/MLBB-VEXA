const express = require('express');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const {
    listActiveMethods,
    listAllMethods,
    saveMethod
} = require('../services/payment-method.service');

const router = express.Router();

router.use(requireAuth);

// Customer: active payment methods only
router.get('/', (req, res) => {
    try {
        const methods = listActiveMethods().map(method => ({
            code: method.code,
            name: method.name,
            payment_details: method.payment_details,
            instructions: method.instructions
        }));

        return res.json({ success: true, methods });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'PAYMENT_METHODS_FETCH_FAILED'
        });
    }
});

// Admin: all payment methods
router.get('/admin/all', requireAdmin, (req, res) => {
    try {
        const methods = listAllMethods();

        return res.json({
            success: true,
            total: methods.length,
            methods
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'PAYMENT_METHODS_FETCH_FAILED'
        });
    }
});

// Admin: update payment method
router.patch('/admin/:code', requireAdmin, (req, res) => {
    try {
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_PAYMENT_METHOD_DATA'
            });
        }

        const code = req.params.code;

        const method = saveMethod({
            code,
            payment_details: req.body.payment_details,
            instructions: req.body.instructions,
            active: false,
            sort_order: req.body.sort_order
        });

        return res.json({
            success: true,
            method: {
                code: method.code,
                name: method.name,
                active: Boolean(method.active),
                details_configured: Boolean(method.payment_details),
                instructions_configured: Boolean(method.instructions)
            }
        });
    } catch (error) {
        const errors = {
            INVALID_PAYMENT_METHOD: 400,
            PAYMENT_DETAILS_TOO_LONG: 400
        };

        return res.status(errors[error.message] || 500).json({
            success: false,
            error: errors[error.message]
                ? error.message
                : 'PAYMENT_METHOD_UPDATE_FAILED'
        });
    }
});

module.exports = router;
