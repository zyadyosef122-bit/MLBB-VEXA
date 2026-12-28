const db = require('../database/database');

const ALLOWED_CODES = {
    vodafone_cash: 'Vodafone Cash',
    instapay: 'InstaPay',
    fawry: 'Fawry'
};

function listActiveMethods() {
    return db.prepare(`
        SELECT code, name, payment_details, instructions
        FROM payment_methods
        WHERE active = 1
        ORDER BY sort_order ASC, id ASC
    `).all();
}

function listAllMethods() {
    return db.prepare(`
        SELECT id, code, name, payment_details,
               instructions, active, sort_order
        FROM payment_methods
        ORDER BY sort_order ASC, id ASC
    `).all();
}

function saveMethod(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('INVALID_PAYMENT_METHOD_DATA');
    }

    const code = String(data.code || '');

    if (!ALLOWED_CODES[code]) {
        throw new Error('INVALID_PAYMENT_METHOD');
    }

    if (
        data.payment_details !== undefined &&
        typeof data.payment_details !== 'string'
    ) {
        throw new Error('INVALID_PAYMENT_DETAILS');
    }

    if (
        data.instructions !== undefined &&
        typeof data.instructions !== 'string'
    ) {
        throw new Error('INVALID_PAYMENT_INSTRUCTIONS');
    }

    const details = (data.payment_details || '').trim();
    const instructions = (data.instructions || '').trim();

    if (details.length > 200 || instructions.length > 500) {
        throw new Error('PAYMENT_DETAILS_TOO_LONG');
    }

    const sortOrder = data.sort_order === undefined
        ? 0
        : Number(data.sort_order);

    if (
        !Number.isSafeInteger(sortOrder) ||
        sortOrder < 0 ||
        sortOrder > 1000
    ) {
        throw new Error('INVALID_SORT_ORDER');
    }

    // لا يتم تفعيل استقبال المدفوعات من هذا المسار.
    db.prepare(`
        INSERT INTO payment_methods
        (
            code, name, payment_details, instructions,
            active, sort_order, updated_at
        )
        VALUES (?, ?, ?, ?, 0, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(code) DO UPDATE SET
            payment_details = excluded.payment_details,
            instructions = excluded.instructions,
            sort_order = excluded.sort_order,
            updated_at = CURRENT_TIMESTAMP
    `).run(
        code,
        ALLOWED_CODES[code],
        details,
        instructions,
        sortOrder
    );

    return listAllMethods().find(method => method.code === code);
}

module.exports = {
    listActiveMethods,
    listAllMethods,
    saveMethod
};
