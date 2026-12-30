const express = require('express');

const community = require('../services/community.service');
const sessions = require('../services/session.service');
const uploadCommunityImage = require('../middleware/community-upload');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

function optionalAuth(req, res, next) {
    const token = req.cookies?.vexa_session;

    if (!token) {
        return next();
    }

    const user = sessions.getSession(token);

    if (user) {
        req.user = user;
    } else {
        res.clearCookie('vexa_session');
    }

    next();
}

const {
    requireAuth,
    requireCommunityStaff
} = require('../middleware/community-auth');

const router = express.Router();

const DATA_DIR = process.env.ABYSS_DATA_DIR
    ? path.resolve(process.env.ABYSS_DATA_DIR)
    : path.join(__dirname, '../storage');

function sendError(res, error, fallback) {
    const errors = {
        INVALID_ID: 400,
        INVALID_POST_CONTENT: 400,
        INVALID_COMMENT_CONTENT: 400,
        INVALID_IMAGE_PATH: 400,
        INVALID_PARENT_COMMENT: 400,
        INVALID_REPORT_REASON: 400,
        INVALID_REPORT_DETAILS: 400,
        INVALID_REPORT_TARGET: 400,
        INVALID_CONTENT_STATUS: 400,
        INVALID_REPORT_STATUS: 400,
        INVALID_REASON: 400,

        AUTHENTICATION_REQUIRED: 401,
        COMMUNITY_STAFF_REQUIRED: 403,
        POST_OWNER_REQUIRED: 403,
        COMMENT_OWNER_REQUIRED: 403,

        POST_NOT_FOUND: 404,
        REPORT_TARGET_NOT_FOUND: 404,

        DUPLICATE_REPORT: 409
    };

    const status = errors[error.message] || 500;

    return res.status(status).json({
        success: false,
        error: status === 500
            ? fallback
            : error.message
    });
}

function validId(value) {
    return /^[1-9]\d*$/.test(String(value)) &&
        Number.isSafeInteger(Number(value));
}

function getOptionalLimit(value) {
    if (value === undefined) return undefined;

    const number = Number(value);

    if (!Number.isInteger(number) || number < 1 || number > 100) {
        throw new Error('INVALID_ID');
    }

    return number;
}

// ==========================================
// PUBLIC POSTS
// ==========================================

router.get('/', optionalAuth, (req, res) => {
    try {
        const limit = getOptionalLimit(req.query.limit);

        const posts = community.listPosts({
            limit,
            beforeId: req.query.beforeId,
            viewerId: req.user ? req.user.id : null
        });

        return res.json({
            success: true,
            posts
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_POSTS_FETCH_FAILED');
    }
});

// ==========================================
// CREATE POST
// ==========================================

router.post('/', requireAuth, uploadCommunityImage, async (req, res) => {
    let savedFile = null;

    try {
        let imagePath = null;

        if (req.file) {
            const buffer = req.file.buffer;

            const isJpeg =
                buffer.length >= 3 &&
                buffer[0] === 0xFF &&
                buffer[1] === 0xD8 &&
                buffer[2] === 0xFF;

            const isPng =
                buffer.length >= 8 &&
                buffer.subarray(0, 8).equals(
                    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
                );

            const isWebp =
                buffer.length >= 12 &&
                buffer.toString('ascii', 0, 4) === 'RIFF' &&
                buffer.toString('ascii', 8, 12) === 'WEBP';

            if (!isJpeg && !isPng && !isWebp) {
                return res.status(400).json({
                    success: false,
                    error: 'INVALID_IMAGE_CONTENT'
                });
            }

            const extension = isJpeg ? 'jpg' : isPng ? 'png' : 'webp';
            const filename = crypto.randomUUID() + '.' + extension;
            const directory = path.join(DATA_DIR, 'community');

            await fs.mkdir(directory, { recursive: true });
            await fs.writeFile(path.join(directory, filename), buffer);

            savedFile = path.join(directory, filename);
            imagePath = 'uploads/community/' + filename;
        }

        const post = community.createPost(
            req.user.id,
            req.body?.content,
            imagePath
        );

        return res.status(201).json({
            success: true,
            post
        });
    } catch (error) {
        if (savedFile) {
            await fs.unlink(savedFile).catch(() => {});
        }

        return sendError(res, error, 'COMMUNITY_POST_CREATE_FAILED');
    }
});

// ==========================================
// SINGLE PUBLIC POST
// ==========================================

router.get('/:postId', optionalAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const post = community.getPost(
            Number(req.params.postId),
            req.user ? req.user.id : null
        );

        if (!post || post.status !== 'published') {
            return res.status(404).json({
                success: false,
                error: 'POST_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            post
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_POST_FETCH_FAILED');
    }
});

// ==========================================
// COMMENTS ROUTES
// ==========================================

router.get('/:postId/comments', (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const limit = getOptionalLimit(req.query.limit);

        const comments = community.listComments(
            Number(req.params.postId),
            { limit }
        );

        if (comments === null) {
            return res.status(404).json({
                success: false,
                error: 'POST_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            comments
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_COMMENTS_FETCH_FAILED');
    }
});

router.post('/:postId/comments', requireAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const comment = community.createComment(
            Number(req.params.postId),
            req.user.id,
            req.body?.content,
            req.body?.parentId
        );

        return res.status(201).json({
            success: true,
            comment
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_COMMENT_CREATE_FAILED');
    }
});

router.patch('/comments/:commentId', requireAuth, (req, res) => {
    if (!validId(req.params.commentId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const comment = community.updateComment(
            Number(req.params.commentId),
            req.user.id,
            req.body?.content
        );

        if (!comment) {
            return res.status(404).json({
                success: false,
                error: 'COMMENT_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            comment
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_COMMENT_UPDATE_FAILED');
    }
});

router.delete('/comments/:commentId', requireAuth, (req, res) => {
    if (!validId(req.params.commentId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const deleted = community.deleteComment(
            Number(req.params.commentId),
            req.user,
            req.body?.reason
        );

        if (!deleted) {
            return res.status(404).json({
                success: false,
                error: 'COMMENT_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            message: 'COMMENT_DELETED'
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_COMMENT_DELETE_FAILED');
    }
});

// ==========================================
// LIKES
// ==========================================

router.post('/:postId/likes', requireAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        return res.json({
            success: true,
            ...community.likePost(
                Number(req.params.postId),
                req.user.id
            )
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_LIKE_FAILED');
    }
});

router.delete('/:postId/likes', requireAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const post = community.getPost(Number(req.params.postId));

        if (!post || post.status !== 'published') {
            return res.status(404).json({
                success: false,
                error: 'POST_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            ...community.unlikePost(
                Number(req.params.postId),
                req.user.id
            )
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_UNLIKE_FAILED');
    }
});

// ==========================================
// REPORTS
// ==========================================

router.post('/reports', requireAuth, (req, res) => {
    try {
        const body = req.body || {};

        const target = {
            ...(body.postId !== undefined
                ? { postId: body.postId }
                : {}),
            ...(body.commentId !== undefined
                ? { commentId: body.commentId }
                : {})
        };

        const report = community.createReport(
            req.user.id,
            target,
            body.reason,
            body.details
        );

        return res.status(201).json({
            success: true,
            report
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_REPORT_CREATE_FAILED');
    }
});

// ==========================================
// OWNER POST OPERATIONS
// ==========================================

router.patch('/:postId', requireAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const post = community.updatePost(
            Number(req.params.postId),
            req.user.id,
            req.body?.content
        );

        if (!post) {
            return res.status(404).json({
                success: false,
                error: 'POST_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            post
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_POST_UPDATE_FAILED');
    }
});

router.delete('/:postId', requireAuth, (req, res) => {
    if (!validId(req.params.postId)) {
        return res.status(400).json({
            success: false,
            error: 'INVALID_ID'
        });
    }

    try {
        const deleted = community.deletePost(
            Number(req.params.postId),
            req.user,
            req.body?.reason
        );

        if (!deleted) {
            return res.status(404).json({
                success: false,
                error: 'POST_NOT_FOUND'
            });
        }

        return res.json({
            success: true,
            message: 'POST_DELETED'
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_POST_DELETE_FAILED');
    }
});

// ==========================================
// STAFF: REPORT MANAGEMENT
// ==========================================

router.get('/admin/reports', requireAuth, requireCommunityStaff, (req, res) => {
    try {
        const limit = getOptionalLimit(req.query.limit);

        const reports = community.listReports(req.user, {
            limit,
            status: req.query.status
        });

        return res.json({
            success: true,
            reports
        });
    } catch (error) {
        return sendError(res, error, 'COMMUNITY_REPORTS_FETCH_FAILED');
    }
});

router.patch(
    '/admin/reports/:reportId',
    requireAuth,
    requireCommunityStaff,
    (req, res) => {
        if (!validId(req.params.reportId)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_ID'
            });
        }

        try {
            const updated = community.reviewReport(
                Number(req.params.reportId),
                req.user,
                req.body?.status,
                req.body?.reason
            );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    error: 'REPORT_NOT_FOUND_OR_ALREADY_REVIEWED'
                });
            }

            return res.json({
                success: true,
                message: 'REPORT_REVIEWED'
            });
        } catch (error) {
            return sendError(res, error, 'COMMUNITY_REPORT_REVIEW_FAILED');
        }
    }
);

// ==========================================
// STAFF: CONTENT MODERATION
// ==========================================

router.patch(
    '/admin/posts/:postId/status',
    requireAuth,
    requireCommunityStaff,
    (req, res) => {
        if (!validId(req.params.postId)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_ID'
            });
        }

        try {
            const updated = community.moderatePost(
                Number(req.params.postId),
                req.user,
                req.body?.status,
                req.body?.reason
            );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    error: 'POST_NOT_FOUND'
                });
            }

            return res.json({
                success: true,
                message: 'POST_MODERATION_UPDATED'
            });
        } catch (error) {
            return sendError(res, error, 'COMMUNITY_POST_MODERATION_FAILED');
        }
    }
);

router.patch(
    '/admin/comments/:commentId/status',
    requireAuth,
    requireCommunityStaff,
    (req, res) => {
        if (!validId(req.params.commentId)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_ID'
            });
        }

        try {
            const updated = community.moderateComment(
                Number(req.params.commentId),
                req.user,
                req.body?.status,
                req.body?.reason
            );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    error: 'COMMENT_NOT_FOUND'
                });
            }

            return res.json({
                success: true,
                message: 'COMMENT_MODERATION_UPDATED'
            });
        } catch (error) {
            return sendError(res, error, 'COMMUNITY_COMMENT_MODERATION_FAILED');
        }
    }
);

module.exports = router;
