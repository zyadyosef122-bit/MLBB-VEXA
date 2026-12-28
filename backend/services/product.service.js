const db = require('../database/database');

function listProducts() {
    return db.prepare(`
        SELECT id, sku, name, description,
               price_minor, currency
        FROM products
        WHERE active = 1
        ORDER BY price_minor ASC, id ASC
    `).all();
}

function listAllProducts() {
    return db.prepare(`
        SELECT id, sku, name, description,
               price_minor, currency, active, updated_at
        FROM products
        ORDER BY id DESC
    `).all();
}

function getProduct(id) {
    return db.prepare(`
        SELECT id, sku, name, description,
               price_minor, currency
        FROM products
        WHERE id = ? AND active = 1
    `).get(id) || null;
}

function validateProduct(data) {
    const sku = String(data.sku || '').trim();
    const name = String(data.name || '').trim();
    const description = String(data.description || '').trim();
    const price = data.price_minor;

    if (!/^[A-Z0-9_-]{3,40}$/.test(sku)) {
        throw new Error('INVALID_SKU');
    }

    if (!name || name.length > 100) {
        throw new Error('INVALID_NAME');
    }

    if (description.length > 500) {
        throw new Error('INVALID_DESCRIPTION');
    }

    if (!Number.isSafeInteger(price) || price < 0) {
        throw new Error('INVALID_PRICE');
    }

    return { sku, name, description, price };
}

function createProduct(data) {
    const { sku, name, description, price } = validateProduct(data);

    const result = db.prepare(`
        INSERT INTO products
        (sku, name, description, price, price_minor, currency, updated_at)
        VALUES (?, ?, ?, ?, ?, 'EGP', CURRENT_TIMESTAMP)
    `).run(sku, name, description, price / 100, price);

    return db.prepare(`
        SELECT id, sku, name, description, price_minor, currency, active
        FROM products WHERE id = ?
    `).get(result.lastInsertRowid);
}

function updateProduct(id, data) {
    const { sku, name, description, price } = validateProduct(data);

    const result = db.prepare(`
        UPDATE products
        SET sku = ?,
            name = ?,
            description = ?,
            price = ?,
            price_minor = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND active = 1
    `).run(sku, name, description, price / 100, price, id);

    if (!result.changes) return null;

    return db.prepare(`
        SELECT id, sku, name, description, price_minor, currency, active
        FROM products WHERE id = ?
    `).get(id);
}

function deactivateProduct(id) {
    const result = db.prepare(`
        UPDATE products
        SET active = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND active = 1
    `).run(id);

    return result.changes > 0;
}

module.exports = {
    listProducts,
    listAllProducts,
    getProduct,
    createProduct,
    updateProduct,
    deactivateProduct
};
