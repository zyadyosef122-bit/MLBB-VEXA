const db = require('./database');

const columns = [
    ['payment_method_code', 'TEXT'],
    ['payment_method_name_snapshot', 'TEXT'],
    ['payment_details_snapshot', 'TEXT'],
    ['payment_instructions_snapshot', 'TEXT']
];

try {
    const existing = db.prepare(
        'PRAGMA table_info(orders)'
    ).all().map(column => column.name);

    for (const [name, type] of columns) {
        if (!existing.includes(name)) {
            db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
            console.log('ADDED:', name);
        } else {
            console.log('EXISTS:', name);
        }
    }

    console.log('\nORDER PAYMENT MIGRATION: SUCCESS');
} catch (error) {
    console.error('MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
