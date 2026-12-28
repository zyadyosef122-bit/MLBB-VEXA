const db = require('./database');

const migrations = {
    orders: {
        order_number: 'TEXT',
        receipt_path: 'TEXT',
        payment_confirmed_at: 'TEXT',
        completed_at: 'TEXT',
        whatsapp_number_snapshot: 'TEXT'
    },
    order_logs: {
        actor_type: "TEXT NOT NULL DEFAULT 'system'",
        actor_id: 'INTEGER'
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
            CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_number
            ON orders(order_number)
            WHERE order_number IS NOT NULL;
        `);
    })();

    console.log('ORDERS V2 MIGRATION: SUCCESS');
} catch (error) {
    console.error('MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
