const express = require('express');

const {
    listProducts,
    listAllProducts,
    createProduct,
    updateProduct,
    deactivateProduct
} = require('../services/product.service');

const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function validId(value) {
    return /^[1-9]\d*$/.test(String(value)) &&
        Number.isSafeInteger(Number(value));
}

// Public: active products only
router.get('/', (req, res) => {
    try {
        return res.json({
            success: true,
            products: listProducts()
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'PRODUCTS_FETCH_FAILED'
        });
    }
});

// Admin: all products, including inactive
router.get('/admin/all', requireAuth, requireAdmin, (req, res) => {
    try {
        return res.json({
            success: true,
            products: listAllProducts()
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'PRODUCTS_FETCH_FAILED'
        });
    }
});

// Admin: create product
router.post('/', requireAuth, requireAdmin, (req, res) => {
    try {
        const product = createProduct(req.body || {});

        return res.status(201).json({
            success: true,
            product
        });
    } catch (error) {
        const errors = {
            INVALID_SKU: 400,
            INVALID_NAME: 400,
            INVALID_PRICE: 400,
            INVALID_DESCRIPTION: 400
        };

        return res.status(errors[error.message] || 500).json({
            success: false,
            error: errors[error.message]
                ? error.message
                : 'PRODUCT_CREATE_FAILED'
        });
    }
});

// Admin: update product
router.patch('/:id', requireAuth, requireAdmin, (req, res) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_PRODUCT_ID'
        });
    }

    try {
        const product = updateProduct(
            Number(req.params.id),
            req.body || {}
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                error: 'PRODUCT_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            product
        });
    } catch (error) {
        const errors = {
            INVALID_SKU: 400,
            INVALID_NAME: 400,
            INVALID_PRICE: 400,
            INVALID_DESCRIPTION: 400
        };

        return res.status(errors[error.message] || 500).json({
            success: false,
            error: errors[error.message]
                ? error.message
                : 'PRODUCT_UPDATE_FAILED'
        });
    }
});

// Admin: deactivate product without deleting order history
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_PRODUCT_ID'
        });
    }

    try {
        const deactivated = deactivateProduct(Number(req.params.id));

        if (!deactivated) {
            return res.status(404).json({
                success: false,
                error: 'PRODUCT_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            message: 'PRODUCT_DEACTIVATED'
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'PRODUCT_DEACTIVATION_FAILED'
        });
    }
});

module.exports = router;
