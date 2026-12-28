const db = require('./database');

const migrations = {
    products: {
        sku: "TEXT",
        price_minor: "INTEGER NOT NULL DEFAULT 0",
        currency: "TEXT NOT NULL DEFAULT 'EGP'",
        updated_at: "TEXT"
    },
    orders: {
        product_name_snapshot: "TEXT",
        unit_price_minor: "INTEGER NOT NULL DEFAULT 0",
        currency: "TEXT NOT NULL DEFAULT 'EGP'",
        idempotency_key: "TEXT"
    }
};

try {
    db.transaction(() => {
        for (const [table, columns] of Object.entries(migrations)) {
            const existing = new Set(
                db.prepare(`PRAGMA table_info(${table})`)
                    .all()
                    .map(column => column.name)
            );

            for (const [name, definition] of Object.entries(columns)) {
                if (!existing.has(name)) {
                    db.exec(
                        `ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`
                    );
                    console.log(`ADDED: ${table}.${name}`);
                }
            }
        }

        db.exec(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency
            ON orders(idempotency_key)
            WHERE idempotency_key IS NOT NULL;

            CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku
            ON products(sku)
            WHERE sku IS NOT NULL;
        `);
    })();

    console.log('COMMERCE DATABASE MIGRATION: SUCCESS');
} catch (error) {
    console.error('MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
