const sessions = require('../services/session.service');

function requireAuth(req, res, next) {
    const token = req.cookies?.vexa_session;

    if (!token) {
        return res.status(401).json({
            success: false,
            error: 'AUTHENTICATION_REQUIRED'
        });
    }

    const user = sessions.getSession(token);

    if (!user) {
        res.clearCookie('vexa_session');
        return res.status(401).json({
            success: false,
            error: 'INVALID_OR_EXPIRED_SESSION'
        });
    }

    req.user = user;
    next();
}

function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            error: 'AUTHENTICATION_REQUIRED'
        });
    }

    if (req.user.role !== 'admin' && !req.user.isOwner) {
        return res.status(403).json({
            success: false,
            error: 'ADMIN_ACCESS_REQUIRED'
        });
    }

    next();
}

function requireOwner(req, res, next) {
    if (!req.user?.isOwner) {
        return res.status(403).json({
            success: false,
            error: 'OWNER_ACCESS_REQUIRED'
        });
    }

    next();
}

module.exports = {
    requireAuth,
    requireAdmin,
    requireOwner
};
