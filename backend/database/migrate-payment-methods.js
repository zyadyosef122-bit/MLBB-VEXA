const db = require('./database');

try {
    db.exec(`
        CREATE TABLE IF NOT EXISTS payment_methods (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            payment_details TEXT NOT NULL DEFAULT '',
            instructions TEXT NOT NULL DEFAULT '',
            active INTEGER NOT NULL DEFAULT 0
                CHECK(active IN (0, 1)),
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    console.log('PAYMENT METHODS TABLE: READY');

    console.table(
        db.prepare('PRAGMA table_info(payment_methods)').all()
    );
} catch (error) {
    console.error('MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
