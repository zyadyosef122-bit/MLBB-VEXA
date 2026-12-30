const express = require('express');
const db = require('../database/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get('/overview', (req, res) => {
    try {
        const count = sql => db.prepare(sql).get().total;
        res.json({
            success: true,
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
        res.status(500).json({ success: false, error: 'ADMIN_OVERVIEW_FAILED' });
    }
});

router.get('/members', (req, res) => {
    try {
        const q = String(req.query.q || '').trim().slice(0, 80);
        const search = '%' + q + '%';
        const members = db.prepare(`
            SELECT id, username, display_name, email, role,
                   community_role, bio, avatar_path, email_verified, created_at
            FROM users
            WHERE ? = '' OR username LIKE ? COLLATE NOCASE
               OR display_name LIKE ? COLLATE NOCASE
               OR email LIKE ? COLLATE NOCASE
            ORDER BY id DESC LIMIT 100
        `).all(q, search, search, search);

        res.json({ success: true, members });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, error: 'ADMIN_MEMBERS_FAILED' });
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
        res.status(500).json({ success: false, error: 'ADMIN_POSTS_FAILED' });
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
        res.status(500).json({ success: false, error: 'ADMIN_REPORTS_FAILED' });
    }
});

module.exports = router;
