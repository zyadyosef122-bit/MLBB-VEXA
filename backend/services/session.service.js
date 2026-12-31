const crypto = require('crypto');
const db = require('../database/database');

const SESSION_DURATION = 24 * 60 * 60 * 1000;

function isOwnerEmail(email) {
    const ownerEmail = String(
        process.env.ABYSS_OWNER_EMAIL || ''
    ).trim().toLowerCase();

    return Boolean(
        ownerEmail &&
        String(email || '').trim().toLowerCase() === ownerEmail
    );
}

function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

    const expiresAt = Date.now() + SESSION_DURATION;

    db.prepare(`
        INSERT INTO sessions (user_id, token_hash, expires_at)
        VALUES (?, ?, ?)
    `).run(userId, tokenHash, expiresAt);

    return { token, expiresAt };
}

function getSession(token) {
    if (typeof token !== 'string' || token.length !== 64) {
        return null;
    }

    const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

    const session = db.prepare(`
        SELECT
            users.id,
            users.email,
            users.role,
            users.community_role,
            users.username,
            users.display_name,
            users.bio,
            users.avatar_path,
            sessions.expires_at
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
    `).get(tokenHash);

    if (!session) return null;

    if (session.expires_at <= Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?')
            .run(tokenHash);
        return null;
    }

    return {
        id: session.id,
        email: session.email,
        role: session.role,
        isOwner: isOwnerEmail(session.email),
        community_role: session.community_role,
        username: session.username,
        display_name: session.display_name,
        bio: session.bio,
        avatar_path: session.avatar_path,
        expiresAt: session.expires_at
    };
}

function deleteSession(token) {
    if (typeof token !== 'string' || token.length !== 64) {
        return false;
    }

    const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

    return db.prepare(
        'DELETE FROM sessions WHERE token_hash = ?'
    ).run(tokenHash).changes > 0;
}

function cleanExpiredSessions() {
    return db.prepare(
        'DELETE FROM sessions WHERE expires_at <= ?'
    ).run(Date.now()).changes;
}

module.exports = {
    createSession,
    getSession,
    deleteSession,
    cleanExpiredSessions
};
