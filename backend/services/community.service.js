const db = require('../database/database');

function validId(value) {
    const id = Number(value);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw new Error('INVALID_ID');
    }

    return id;
}

function requiredText(value, errorCode, maxLength) {
    if (typeof value !== 'string') {
        throw new Error(errorCode);
    }

    const text = value.trim();

    if (!text || text.length > maxLength) {
        throw new Error(errorCode);
    }

    return text;
}

function optionalText(value, errorCode, maxLength) {
    if (value === undefined || value === null) {
        return null;
    }

    if (typeof value !== 'string') {
        throw new Error(errorCode);
    }

    const text = value.trim();

    if (text.length > maxLength) {
        throw new Error(errorCode);
    }

    return text || null;
}

function ensureStaff(actor) {
    if (
        !actor ||
        (actor.role !== 'admin' &&
        actor.community_role !== 'moderator')
    ) {
        throw new Error('COMMUNITY_STAFF_REQUIRED');
    }
}

function isAdmin(actor) {
    return Boolean(actor && actor.role === 'admin');
}

function logModeration(actorId, targetType, targetId, action, reason) {
    db.prepare(`
        INSERT INTO community_moderation_logs
        (moderator_id, target_type, target_id, action, reason)
        VALUES (?, ?, ?, ?, ?)
    `).run(
        validId(actorId),
        targetType,
        validId(targetId),
        action,
        reason || null
    );
}

// ==========================================
// POSTS
// ==========================================

function listPosts(options = {}) {
    const limit = Math.min(
        Math.max(Number(options.limit) || 20, 1),
        50
    );

    const beforeId = options.beforeId
        ? validId(options.beforeId)
        : null;

    const viewerId = options.viewerId
        ? validId(options.viewerId)
        : null;

    return db.prepare(`
        SELECT
            p.id,
            p.user_id,
            p.content,
            p.image_path,
            p.created_at,
            p.updated_at,
            COALESCE(p.mediation_enabled, 0) AS mediation_enabled,
            u.username AS author_username,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS author_display_name,
            u.avatar_path AS author_avatar_path,

            (SELECT COUNT(*)
             FROM community_likes l
             WHERE l.post_id = p.id) AS likes_count,

            (SELECT COUNT(*)
             FROM community_comments c
             WHERE c.post_id = p.id
               AND c.status = 'published') AS comments_count,

            CASE WHEN ? IS NOT NULL AND EXISTS (
                SELECT 1
                FROM community_likes l
                WHERE l.post_id = p.id
                  AND l.user_id = ?
            ) THEN 1 ELSE 0 END AS viewer_liked

        FROM community_posts p
        LEFT JOIN users u ON u.id = p.user_id
        WHERE p.status = 'published'
          AND (? IS NULL OR p.id < ?)
        ORDER BY p.id DESC
        LIMIT ?
    `).all(
        viewerId,
        viewerId,
        beforeId,
        beforeId,
        limit
    );
}

function getPost(postId, viewerId = null) {
    const id = validId(postId);
    const viewer = viewerId ? validId(viewerId) : null;

    return db.prepare(`
        SELECT
            p.id,
            p.user_id,
            p.content,
            p.image_path,
            p.status,
            p.created_at,
            p.updated_at,
            COALESCE(p.mediation_enabled, 0) AS mediation_enabled,
            u.username AS author_username,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS author_display_name,
            u.avatar_path AS author_avatar_path,

            (SELECT COUNT(*)
             FROM community_likes l
             WHERE l.post_id = p.id) AS likes_count,

            (SELECT COUNT(*)
             FROM community_comments c
             WHERE c.post_id = p.id
               AND c.status = 'published') AS comments_count,

            CASE WHEN ? IS NOT NULL AND EXISTS (
                SELECT 1
                FROM community_likes l
                WHERE l.post_id = p.id
                  AND l.user_id = ?
            ) THEN 1 ELSE 0 END AS viewer_liked

        FROM community_posts p
        LEFT JOIN users u ON u.id = p.user_id
        WHERE p.id = ?
    `).get(viewer, viewer, id) || null;
}

function createPost(userId, content, imagePath = null) {
    const uid = validId(userId);
    const text = String(content || '').trim();
    const image = optionalText(
        imagePath,
        'INVALID_IMAGE_PATH',
        500
    );

    if (!text && !image) {
        throw new Error('INVALID_POST_CONTENT');
    }

    if (text.length > 5000) {
        throw new Error('INVALID_POST_CONTENT');
    }

    const result = db.prepare(`
        INSERT INTO community_posts
        (user_id, content, image_path)
        VALUES (?, ?, ?)
    `).run(uid, text, image);

    return getPost(result.lastInsertRowid);
}

function updatePost(postId, userId, content) {
    const id = validId(postId);
    const uid = validId(userId);
    const text = requiredText(content, 'INVALID_POST_CONTENT', 5000);

    const result = db.prepare(`
        UPDATE community_posts
        SET content = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND user_id = ?
          AND c.status = 'published'
    `).run(text, id, uid);

    if (!result.changes) return null;

    return getPost(id);
}

function deletePost(postId, actor, reason = null) {
    const id = validId(postId);

    if (!actor || !actor.id) {
        throw new Error('AUTHENTICATION_REQUIRED');
    }

    const uid = validId(actor.id);
    const post = getPost(id);

    if (!post || post.status !== 'published') {
        return false;
    }

    const staff = isStaff(actor);

    if (post.user_id !== uid && !staff) {
        throw new Error('POST_OWNER_REQUIRED');
    }

    const transaction = db.transaction(() => {
        db.prepare(`
            UPDATE community_posts
            SET status = 'deleted',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(id);

        if (staff) {
            logModeration(
                uid,
                'post',
                id,
                'deleted',
                reason
            );
        }
    });

    transaction();
    return true;
}

function isStaff(actor) {
    return Boolean(
        actor &&
        (actor.role === 'admin' ||
        actor.community_role === 'moderator')
    );
}

function moderatePost(postId, actor, status, reason) {
    ensureStaff(actor);

    const id = validId(postId);
    const uid = validId(actor.id);

    if (!['published', 'hidden', 'deleted'].includes(status)) {
        throw new Error('INVALID_CONTENT_STATUS');
    }

    const note = optionalText(reason, 'INVALID_REASON', 500);

    const transaction = db.transaction(() => {
        const result = db.prepare(`
            UPDATE community_posts
            SET status = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(status, id);

        if (!result.changes) return false;

        logModeration(uid, 'post', id, status, note);
        return true;
    });

    return transaction();
}

// ==========================================
// COMMENTS AND REPLIES
// ==========================================

function listComments(postId, options = {}) {
    const pid = validId(postId);
    const limit = Math.min(
        Math.max(Number(options.limit) || 50, 1),
        100
    );

    const post = db.prepare(`
        SELECT id
        FROM community_posts
        WHERE id = ? AND status = 'published'
    `).get(pid);

    if (!post) return null;

    return db.prepare(`
        SELECT
            c.id,
            c.post_id,
            c.user_id,
            c.parent_id,
            c.content,
            c.created_at,
            c.updated_at,
            u.username AS author_username,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS author_display_name,
            u.avatar_path AS author_avatar_path
        FROM community_comments c
        LEFT JOIN users u ON u.id = c.user_id
        WHERE c.post_id = ?
          AND status = 'published'
        ORDER BY c.id ASC
        LIMIT ?
    `).all(pid, limit);
}

function createComment(postId, userId, content, parentId = null) {
    const pid = validId(postId);
    const uid = validId(userId);
    const text = requiredText(
        content,
        'INVALID_COMMENT_CONTENT',
        2000
    );

    const parent = parentId === null || parentId === undefined
        ? null
        : validId(parentId);

    const transaction = db.transaction(() => {
        const post = db.prepare(`
            SELECT id
            FROM community_posts
            WHERE id = ? AND status = 'published'
        `).get(pid);

        if (!post) {
            throw new Error('POST_NOT_FOUND');
        }

        if (parent !== null) {
            const parentComment = db.prepare(`
                SELECT id
                FROM community_comments
                WHERE id = ?
                  AND post_id = ?
                  AND status = 'published'
            `).get(parent, pid);

            if (!parentComment) {
                throw new Error('INVALID_PARENT_COMMENT');
            }
        }

        const result = db.prepare(`
            INSERT INTO community_comments
            (post_id, user_id, parent_id, content)
            VALUES (?, ?, ?, ?)
        `).run(pid, uid, parent, text);

        return db.prepare(`
            SELECT *
            FROM community_comments
            WHERE id = ?
        `).get(result.lastInsertRowid);
    });

    return transaction();
}

function updateComment(commentId, userId, content) {
    const id = validId(commentId);
    const uid = validId(userId);
    const text = requiredText(
        content,
        'INVALID_COMMENT_CONTENT',
        2000
    );

    const result = db.prepare(`
        UPDATE community_comments
        SET content = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND user_id = ?
          AND status = 'published'
    `).run(text, id, uid);

    if (!result.changes) return null;

    return db.prepare(`
        SELECT *
        FROM community_comments
        WHERE id = ?
    `).get(id);
}

function deleteComment(commentId, actor, reason = null) {
    const id = validId(commentId);

    if (!actor || !actor.id) {
        throw new Error('AUTHENTICATION_REQUIRED');
    }

    const uid = validId(actor.id);

    const comment = db.prepare(`
        SELECT id, user_id, status
        FROM community_comments
        WHERE id = ?
    `).get(id);

    if (!comment || comment.status !== 'published') {
        return false;
    }

    const staff = isStaff(actor);

    if (comment.user_id !== uid && !staff) {
        throw new Error('COMMENT_OWNER_REQUIRED');
    }

    const transaction = db.transaction(() => {
        db.prepare(`
            UPDATE community_comments
            SET status = 'deleted',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(id);

        if (staff) {
            logModeration(
                uid,
                'comment',
                id,
                'deleted',
                reason
            );
        }
    });

    transaction();
    return true;
}

function moderateComment(commentId, actor, status, reason) {
    ensureStaff(actor);

    const id = validId(commentId);
    const uid = validId(actor.id);

    if (!['published', 'hidden', 'deleted'].includes(status)) {
        throw new Error('INVALID_CONTENT_STATUS');
    }

    const note = optionalText(reason, 'INVALID_REASON', 500);

    const transaction = db.transaction(() => {
        const result = db.prepare(`
            UPDATE community_comments
            SET status = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(status, id);

        if (!result.changes) return false;

        logModeration(uid, 'comment', id, status, note);
        return true;
    });

    return transaction();
}

// ==========================================
// LIKES
// ==========================================

function likePost(postId, userId) {
    const pid = validId(postId);
    const uid = validId(userId);

    const post = db.prepare(`
        SELECT id
        FROM community_posts
        WHERE id = ? AND status = 'published'
    `).get(pid);

    if (!post) {
        throw new Error('POST_NOT_FOUND');
    }

    db.prepare(`
        INSERT INTO community_likes (post_id, user_id)
        VALUES (?, ?)
        ON CONFLICT(post_id, user_id) DO NOTHING
    `).run(pid, uid);

    return {
        liked: true,
        likes_count: db.prepare(`
            SELECT COUNT(*) AS count
            FROM community_likes
            WHERE post_id = ?
        `).get(pid).count
    };
}

function unlikePost(postId, userId) {
    const pid = validId(postId);
    const uid = validId(userId);

    db.prepare(`
        DELETE FROM community_likes
        WHERE post_id = ? AND user_id = ?
    `).run(pid, uid);

    return {
        liked: false,
        likes_count: db.prepare(`
            SELECT COUNT(*) AS count
            FROM community_likes
            WHERE post_id = ?
        `).get(pid).count
    };
}

// ==========================================
// REPORTS
// ==========================================

function createReport(reporterId, target, reason, details = null) {
    const uid = validId(reporterId);
    const reportReason = requiredText(
        reason,
        'INVALID_REPORT_REASON',
        60
    );

    const reportDetails = optionalText(
        details,
        'INVALID_REPORT_DETAILS',
        1000
    );

    const hasPost = target && target.postId !== undefined;
    const hasComment = target && target.commentId !== undefined;

    if (Boolean(hasPost) === Boolean(hasComment)) {
        throw new Error('INVALID_REPORT_TARGET');
    }

    const postId = hasPost ? validId(target.postId) : null;
    const commentId = hasComment ? validId(target.commentId) : null;

    const transaction = db.transaction(() => {
        if (postId !== null) {
            const post = db.prepare(`
                SELECT id
                FROM community_posts
                WHERE id = ? AND status = 'published'
            `).get(postId);

            if (!post) throw new Error('REPORT_TARGET_NOT_FOUND');
        } else {
            const comment = db.prepare(`
                SELECT id
                FROM community_comments
                WHERE id = ? AND status = 'published'
            `).get(commentId);

            if (!comment) throw new Error('REPORT_TARGET_NOT_FOUND');
        }

        const duplicate = db.prepare(`
            SELECT id
            FROM community_reports
            WHERE reporter_id = ?
              AND status = 'pending'
              AND (
                (? IS NOT NULL AND post_id = ?)
                OR
                (? IS NOT NULL AND comment_id = ?)
              )
            LIMIT 1
        `).get(
            uid,
            postId,
            postId,
            commentId,
            commentId
        );

        if (duplicate) {
            throw new Error('DUPLICATE_REPORT');
        }

        const result = db.prepare(`
            INSERT INTO community_reports
            (reporter_id, post_id, comment_id, reason, details)
            VALUES (?, ?, ?, ?, ?)
        `).run(
            uid,
            postId,
            commentId,
            reportReason,
            reportDetails
        );

        return db.prepare(`
            SELECT *
            FROM community_reports
            WHERE id = ?
        `).get(result.lastInsertRowid);
    });

    return transaction();
}

function listReports(actor, options = {}) {
    ensureStaff(actor);

    const limit = Math.min(
        Math.max(Number(options.limit) || 50, 1),
        100
    );

    const status = options.status || 'pending';

    if (!['pending', 'reviewed', 'dismissed', 'actioned', 'all'].includes(status)) {
        throw new Error('INVALID_REPORT_STATUS');
    }

    if (status === 'all') {
        return db.prepare(`
            SELECT *
            FROM community_reports
            ORDER BY created_at DESC, id DESC
            LIMIT ?
        `).all(limit);
    }

    return db.prepare(`
        SELECT *
        FROM community_reports
        WHERE status = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
    `).all(status, limit);
}

function reviewReport(reportId, actor, status, reason = null) {
    ensureStaff(actor);

    const id = validId(reportId);
    const uid = validId(actor.id);

    if (!['reviewed', 'dismissed', 'actioned'].includes(status)) {
        throw new Error('INVALID_REPORT_STATUS');
    }

    const note = optionalText(reason, 'INVALID_REASON', 500);

    const transaction = db.transaction(() => {
        const result = db.prepare(`
            UPDATE community_reports
            SET status = ?,
                reviewed_by = ?,
                reviewed_at = CURRENT_TIMESTAMP
            WHERE id = ? AND status = 'pending'
        `).run(status, uid, id);

        if (!result.changes) return false;

        logModeration(uid, 'report', id, status, note);
        return true;
    });

    return transaction();
}

module.exports = {
    listPosts,
    getPost,
    createPost,
    updatePost,
    deletePost,
    moderatePost,

    listComments,
    createComment,
    updateComment,
    deleteComment,
    moderateComment,

    likePost,
    unlikePost,

    createReport,
    listReports,
    reviewReport
};
