const express = require('express');
const db = require('../database/database');
const {
    requireAuth,
    requireAdmin,
    requireOwner
} = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/overview', (req, res) => {
    try {
        const count = sql => db.prepare(sql).get().total;

        res.json({
            success: true,
            identity: {
                username: req.user.username,
                role: req.user.role,
                isOwner: Boolean(req.user.isOwner)
            },
            overview: {
                members: count('SELECT COUNT(*) AS total FROM users'),
                admins: count("SELECT COUNT(*) AS total FROM users WHERE role='admin'"),
                moderators: count("SELECT COUNT(*) AS total FROM users WHERE community_role='moderator'"),
                posts: count('SELECT COUNT(*) AS total FROM community_posts'),
                comments: count('SELECT COUNT(*) AS total FROM community_comments'),
                reports: count('SELECT COUNT(*) AS total FROM community_reports'),
                pendingReports: count("SELECT COUNT(*) AS total FROM community_reports WHERE status='pending'"),
                events: count('SELECT COUNT(*) AS total FROM community_events')
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: 'ADMIN_OVERVIEW_FAILED'
        });
    }
});

router.get('/members', (req, res) => {
    try {
        const q = String(req.query.q || '').trim().slice(0, 80);
        const search = '%' + q + '%';

        const ownerEmail = String(
            process.env.ABYSS_OWNER_EMAIL || ''
        ).trim().toLowerCase();

        const members = db.prepare(`
            SELECT
                id,
                username,
                display_name,
                email,
                role,
                community_role,
                bio,
                avatar_path,
                email_verified,
                created_at,
                CASE
                    WHEN ? <> '' AND lower(email) = ? THEN 1
                    ELSE 0
                END AS is_owner
            FROM users
            WHERE ? = ''
               OR username LIKE ? COLLATE NOCASE
               OR display_name LIKE ? COLLATE NOCASE
               OR email LIKE ? COLLATE NOCASE
            ORDER BY id DESC
            LIMIT 100
        `).all(
            ownerEmail,
            ownerEmail,
            q,
            search,
            search,
            search
        );

        res.json({ success: true, members });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: 'ADMIN_MEMBERS_FAILED'
        });
    }
});

/* Only OWNER can change another user's admin permission. */
router.patch('/members/:id/role', requireOwner, (req, res) => {
    try {
        const targetId = Number(req.params.id);
        const newRole = String(req.body?.role || '');

        if (!Number.isSafeInteger(targetId) || targetId <= 0) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_MEMBER_ID'
            });
        }

        if (!['admin', 'customer'].includes(newRole)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_ROLE'
            });
        }

        if (targetId === Number(req.user.id)) {
            return res.status(403).json({
                success: false,
                error: 'OWNER_CANNOT_CHANGE_OWN_ROLE'
            });
        }

        const target = db.prepare(`
            SELECT id, email, username, role
            FROM users
            WHERE id = ?
        `).get(targetId);

        if (!target) {
            return res.status(404).json({
                success: false,
                error: 'MEMBER_NOT_FOUND'
            });
        }

        const ownerEmail = String(
            process.env.ABYSS_OWNER_EMAIL || ''
        ).trim().toLowerCase();

        if (
            ownerEmail &&
            String(target.email).trim().toLowerCase() === ownerEmail
        ) {
            return res.status(403).json({
                success: false,
                error: 'OWNER_ACCOUNT_PROTECTED'
            });
        }

        db.prepare(`
            UPDATE users
            SET role = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(newRole, targetId);

        return res.json({
            success: true,
            member: {
                id: target.id,
                username: target.username,
                role: newRole
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: 'ROLE_UPDATE_FAILED'
        });
    }
});

router.get('/posts', (req, res) => {
    try {
        const posts = db.prepare(`
            SELECT p.id, p.content, p.status, p.created_at,
                   u.username, u.display_name
            FROM community_posts p
            LEFT JOIN users u ON u.id = p.user_id
            ORDER BY p.id DESC LIMIT 100
        `).all();

        res.json({ success: true, posts });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: 'ADMIN_POSTS_FAILED'
        });
    }
});

router.get('/reports', (req, res) => {
    try {
        const reports = db.prepare(`
            SELECT r.*, u.username AS reporter_username
            FROM community_reports r
            LEFT JOIN users u ON u.id = r.reporter_id
            ORDER BY r.id DESC LIMIT 100
        `).all();

        res.json({ success: true, reports });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: 'ADMIN_REPORTS_FAILED'
        });
    }
});

module.exports = router;
