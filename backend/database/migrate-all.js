const { spawnSync } = require('child_process');
const path = require('path');

const migrations = [
    'migrate-commerce.js',
    'migrate-community.js',
    'migrate-profiles.js',
    'migrate-mediation.js',
    'migrate-orders-v2.js',
    'migrate-order-payment.js',
    'migrate-payment-methods.js'
];

console.log('ABYSS STORE DATABASE MIGRATIONS START');

for (const file of migrations) {
    console.log('\n========== ' + file + ' ==========');

    const result = spawnSync(
        process.execPath,
        [path.join(__dirname, file)],
        {
            cwd: __dirname,
            env: process.env,
            stdio: 'inherit'
        }
    );

    if (result.error) {
        console.error(result.error.message);
        process.exit(1);
    }

    if (result.status !== 0) {
        console.error('MIGRATION FAILED:', file);
        process.exit(result.status || 1);
    }
}

console.log('ALL MIGRATIONS COMPLETED SUCCESSFULLY');
