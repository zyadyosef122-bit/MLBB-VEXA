const { requireAuth } = require('./auth');

function isCommunityAdmin(user) {
    return Boolean(user && user.role === 'admin');
}

function isCommunityModerator(user) {
    return Boolean(
        user &&
        user.community_role === 'moderator'
    );
}

function isCommunityStaff(user) {
    return isCommunityAdmin(user) ||
        isCommunityModerator(user);
}

// Admin and moderator can perform moderation actions.
function requireCommunityStaff(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: 'AUTHENTICATION_REQUIRED'
        });
    }

    if (!isCommunityStaff(req.user)) {
        return res.status(403).json({
            success: false,
            error: 'COMMUNITY_STAFF_REQUIRED'
        });
    }

    next();
}

// Only the main admin can manage community settings and events.
function requireCommunityAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: 'AUTHENTICATION_REQUIRED'
        });
    }

    if (!isCommunityAdmin(req.user)) {
        return res.status(403).json({
            success: false,
            error: 'COMMUNITY_ADMIN_REQUIRED'
        });
    }

    next();
}

module.exports = {
    requireAuth,
    requireCommunityStaff,
    requireCommunityAdmin,
    isCommunityAdmin,
    isCommunityModerator,
    isCommunityStaff
};
