const express = require('express');
const crypto = require('crypto');
const db = require('../database/database');

const auth = require('../services/auth.service');
const sessions = require('../services/session.service');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const COOKIE_NAME = 'vexa_session';
const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000
};

const loginAttempts = new Map();

function loginLimit(req, res, next) {
    const ip = req.ip;
    const now = Date.now();
    const record = loginAttempts.get(ip) || { count: 0, resetAt: now + 900000 };

    if (now > record.resetAt) {
        record.count = 0;
        record.resetAt = now + 900000;
    }

    if (record.count >= 5) {
        return res.status(429).json({
            success: false,
            error: 'TOO_MANY_ATTEMPTS'
        });
    }

    req.loginRecord = record;
    req.loginIp = ip;
    next();
}

router.post('/register', async (req, res) => {
    try {
        const { email, password } = req.body || {};

        const user = await auth.register(email, password);

        return res.status(201).json({
            success: true,
            user: {
                ...user,
                ...(
                    db.prepare(`
                        SELECT username, display_name, bio, avatar_path
                        FROM users WHERE id = ?
                    `).get(user.id) || {}
                )
            }
        });
    } catch (error) {
        const knownErrors = {
            INVALID_EMAIL: 400,
            INVALID_PASSWORD: 400,
            EMAIL_ALREADY_EXISTS: 409
        };

        return res.status(knownErrors[error.message] || 500).json({
            success: false,
            error: knownErrors[error.message]
                ? error.message
                : 'REGISTRATION_FAILED'
        });
    }
});

router.post('/login', loginLimit, async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const user = await auth.verifyPassword(email, password);

        if (!user) {
            req.loginRecord.count++;
            loginAttempts.set(req.loginIp, req.loginRecord);

            return res.status(401).json({
                success: false,
                error: 'INVALID_CREDENTIALS'
            });
        }

        loginAttempts.delete(req.loginIp);

        const session = sessions.createSession(user.id);

        res.cookie(COOKIE_NAME, session.token, COOKIE_OPTIONS);

        return res.json({
            success: true,
            user
        });
    } catch {
        return res.status(500).json({
            success: false,
            error: 'LOGIN_FAILED'
        });
    }
});

router.post('/logout', requireAuth, (req, res) => {
    const token = req.cookies[COOKIE_NAME];

    sessions.deleteSession(token);
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);

    return res.json({ success: true });
});


router.get('/me', requireAuth, (req, res) => {
    res.json({
        success: true,
        user: {
            id: req.user.id,
            email: req.user.email,
            role: req.user.role,
            username: req.user.username,
            display_name: req.user.display_name,
            bio: req.user.bio,
            avatar_path: req.user.avatar_path
        }
    });
});

module.exports = router;
