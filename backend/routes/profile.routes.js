const express = require('express');
const multer = require('multer');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const db = require('../database/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const DATA_DIR = process.env.ABYSS_DATA_DIR
    ? path.resolve(process.env.ABYSS_DATA_DIR)
    : path.join(__dirname, '../storage');

const avatarDirectory = path.join(DATA_DIR, 'avatars');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    fileFilter(req, file, callback) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
            return callback(new Error('INVALID_IMAGE_TYPE'));
        }
        callback(null, true);
    }
});

function uploadAvatar(req, res, next) {
    upload.single('image')(req, res, error => {
        if (!error) return next();

        const tooLarge = error.code === 'LIMIT_FILE_SIZE';
        return res.status(400).json({
            success: false,
            error: tooLarge ? 'IMAGE_TOO_LARGE' : (error.message || 'IMAGE_UPLOAD_FAILED')
        });
    });
}

function profileSelect(where, value) {
    return db.prepare(`
        SELECT
            id, username, display_name, bio, avatar_path, created_at
        FROM users
        WHERE ${where} = ?
    `).get(value);
}

function publicProfile(user) {
    if (!user) return null;

    const stats = db.prepare(`
        SELECT
            (SELECT COUNT(*) FROM community_posts
             WHERE user_id = ? AND status = 'published') AS posts_count,
            (SELECT COUNT(*) FROM community_comments
             WHERE user_id = ? AND status = 'published') AS comments_count
    `).get(user.id, user.id);

    return { ...user, ...stats };
}

function validText(value, max, allowEmpty = false) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if ((!allowEmpty && !text) || text.length > max) return null;
    return text;
}

router.get('/me', requireAuth, (req, res) => {
    const user = profileSelect('id', req.user.id);
    return res.json({ success: true, profile: publicProfile(user) });
});


// Public community members directory.
// Only public profile fields are returned.
router.get('/members', (req, res) => {
    try {
        const search = String(req.query.search || '').trim().slice(0, 40);
        const limitValue = Number(req.query.limit || 50);
        const limit = Number.isInteger(limitValue)
            ? Math.min(Math.max(limitValue, 1), 50)
            : 50;
        const pattern = `%${search}%`;

        const members = db.prepare(`
            SELECT
                u.id,
                u.username,
                COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name,
                u.bio,
                u.avatar_path,
                u.created_at,
                (SELECT COUNT(*)
                 FROM community_posts p
                 WHERE p.user_id = u.id
                   AND p.status = 'published') AS posts_count,
                (SELECT COUNT(*)
                 FROM community_comments c
                 WHERE c.user_id = u.id
                   AND c.status = 'published') AS comments_count
            FROM users u
            WHERE (
                ? = ''
                OR u.username LIKE ? COLLATE NOCASE
                OR COALESCE(u.display_name, '') LIKE ? COLLATE NOCASE
            )
            ORDER BY u.id DESC
            LIMIT ?
        `).all(search, pattern, pattern, limit);

        return res.json({ success: true, members });
    } catch (error) {
        console.error('COMMUNITY MEMBERS:', error.message);
        return res.status(500).json({
            success: false,
            error: 'MEMBERS_FETCH_FAILED'
        });
    }
});

router.get('/:username', (req, res) => {
    const username = String(req.params.username || '');
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return res.status(400).json({ success: false, error: 'INVALID_USERNAME' });
    }

    const user = db.prepare(`
        SELECT id, username, display_name, bio, avatar_path, created_at
        FROM users WHERE username = ? COLLATE NOCASE
    `).get(username);

    if (!user) {
        return res.status(404).json({ success: false, error: 'PROFILE_NOT_FOUND' });
    }

    return res.json({ success: true, profile: publicProfile(user) });
});

router.patch('/me', requireAuth, (req, res) => {
    const body = req.body || {};
    const username = validText(body.username, 20);
    const displayName = validText(body.display_name, 40);
    const bio = body.bio === undefined ? undefined : validText(body.bio, 250, true);

    if (!username || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return res.status(400).json({ success: false, error: 'INVALID_USERNAME' });
    }

    if (!displayName) {
        return res.status(400).json({ success: false, error: 'INVALID_DISPLAY_NAME' });
    }

    if (body.bio !== undefined && bio === null) {
        return res.status(400).json({ success: false, error: 'INVALID_BIO' });
    }

    try {
        if (bio === undefined) {
            db.prepare(`
                UPDATE users
                SET username = ?, display_name = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(username, displayName, req.user.id);
        } else {
            db.prepare(`
                UPDATE users
                SET username = ?, display_name = ?, bio = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(username, displayName, bio, req.user.id);
        }

        const profile = profileSelect('id', req.user.id);
        return res.json({ success: true, profile });
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(409).json({ success: false, error: 'USERNAME_ALREADY_EXISTS' });
        }
        console.error('PROFILE UPDATE:', error.message);
        return res.status(500).json({ success: false, error: 'PROFILE_UPDATE_FAILED' });
    }
});

router.post('/me/avatar', requireAuth, uploadAvatar, async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: 'IMAGE_REQUIRED' });
    }

    const buffer = req.file.buffer;
    const jpeg = buffer.length >= 3 &&
        buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
    const png = buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const webp = buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';

    if (!jpeg && !png && !webp) {
        return res.status(400).json({ success: false, error: 'INVALID_IMAGE_CONTENT' });
    }

    const extension = jpeg ? 'jpg' : png ? 'png' : 'webp';
    const filename = `${crypto.randomUUID()}.${extension}`;
    const target = path.join(avatarDirectory, filename);

    try {
        await fs.mkdir(avatarDirectory, { recursive: true });
        await fs.writeFile(target, buffer, { flag: 'wx' });

        const old = db.prepare('SELECT avatar_path FROM users WHERE id = ?')
            .get(req.user.id);

        db.prepare(`
            UPDATE users SET avatar_path = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(`uploads/avatars/${filename}`, req.user.id);

        if (old?.avatar_path && /^uploads\/avatars\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(old.avatar_path)) {
            await fs.unlink(path.join(avatarDirectory, path.basename(old.avatar_path))).catch(() => {});
        }

        return res.json({
            success: true,
            avatar_path: `uploads/avatars/${filename}`
        });
    } catch (error) {
        await fs.unlink(target).catch(() => {});
        console.error('AVATAR SAVE:', error.message);
        return res.status(500).json({ success: false, error: 'AVATAR_UPLOAD_FAILED' });
    }
});

router.delete('/me/avatar', requireAuth, async (req, res) => {
    try {
        const user = db.prepare('SELECT avatar_path FROM users WHERE id = ?')
            .get(req.user.id);

        db.prepare(`
            UPDATE users SET avatar_path = NULL, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(req.user.id);

        if (user?.avatar_path && /^uploads\/avatars\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(user.avatar_path)) {
            await fs.unlink(
                path.join(avatarDirectory, path.basename(user.avatar_path))
            ).catch(() => {});
        }

        return res.json({ success: true });
    } catch (error) {
        console.error('AVATAR DELETE:', error.message);
        return res.status(500).json({ success: false, error: 'AVATAR_DELETE_FAILED' });
    }
});

module.exports = router;
