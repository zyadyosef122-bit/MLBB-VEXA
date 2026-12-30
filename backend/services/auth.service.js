const crypto = require('crypto');
const db = require('../database/database');

const scrypt = (password, salt) =>
    new Promise((resolve, reject) => {
        crypto.scrypt(password, salt, 64, (err, key) => {
            if (err) reject(err);
            else resolve(key.toString('hex'));
        });
    });

async function register(email, password) {
    email = String(email || '').trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('INVALID_EMAIL');
    }

    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        throw new Error('INVALID_PASSWORD');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await scrypt(password, salt);

    try {
        const local = email.split('@')[0]
            .normalize('NFKD')
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, '')
            .slice(0, 18);

        const base = local.length >= 3 ? local : 'member';
        let username = base;
        let suffix = 1;

        while (db.prepare(
            'SELECT id FROM users WHERE username = ? COLLATE NOCASE'
        ).get(username)) {
            username = `${base}${suffix++}`;
        }

        const result = db.prepare(`
            INSERT INTO users
                (email, password_hash, username, display_name)
            VALUES (?, ?, ?, ?)
        `).run(email, `${salt}:${passwordHash}`, username, username);

        return {
            id: Number(result.lastInsertRowid),
            email,
            username,
            display_name: username
        };
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            throw new Error('EMAIL_ALREADY_EXISTS');
        }
        throw error;
    }
}

async function verifyPassword(email, password) {
    const user = db.prepare(`
        SELECT id, email, password_hash, role
        FROM users
        WHERE email = ?
    `).get(String(email || '').trim().toLowerCase());

    if (!user || typeof password !== 'string') return null;

    const [salt, storedHash] = user.password_hash.split(':');
    if (!salt || !storedHash) return null;

    const calculated = await scrypt(password, salt);

    const a = Buffer.from(storedHash, 'hex');
    const b = Buffer.from(calculated, 'hex');

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
    }

    return { id: user.id, email: user.email, role: user.role };
}

module.exports = { register, verifyPassword };
