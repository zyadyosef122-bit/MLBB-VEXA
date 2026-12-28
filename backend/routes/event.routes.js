const express = require('express');
const events = require('../services/event.service');
const {
    requireAuth,
    requireCommunityAdmin
} = require('../middleware/community-auth');

const router = express.Router();

function sendError(res, error) {
    const errors = {
        INVALID_ID: 400,
        INVALID_EVENT_DATA: 400,
        INVALID_EVENT_TITLE: 400,
        INVALID_EVENT_DESCRIPTION: 400,
        INVALID_EVENT_TYPE: 400,
        INVALID_EVENT_DATE: 400,
        INVALID_EVENT_DATE_RANGE: 400,
        INVALID_EVENT_REWARDS: 400,
        INVALID_EVENT_SOURCE: 400,
        INVALID_EVENT_STATUS: 400,
        AUTHENTICATION_REQUIRED: 401,
        COMMUNITY_ADMIN_REQUIRED: 403
    };

    const status = errors[error.message] || 500;

    return res.status(status).json({
        success: false,
        error: status === 500 ? 'EVENT_OPERATION_FAILED' : error.message
    });
}

function run(res, callback, successStatus = 200) {
    try {
        const result = callback();

        if (result === null) {
            return res.status(404).json({
                success: false,
                error: 'EVENT_NOT_FOUND'
            });
        }

        return res.status(successStatus).json({
            success: true,
            data: result
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// Public: published events only
router.get('/', (req, res) => {
    return run(res, () => events.listPublished(req.query.limit));
});

// Admin: all events, including drafts and archived
router.get(
    '/admin',
    requireAuth,
    requireCommunityAdmin,
    (req, res) => run(res, () => events.listAdmin(req.query.limit))
);

// Admin: create draft
router.post(
    '/',
    requireAuth,
    requireCommunityAdmin,
    (req, res) => run(
        res,
        () => events.create(req.body, req.user.id),
        201
    )
);

// Admin: update event
router.patch(
    '/:eventId',
    requireAuth,
    requireCommunityAdmin,
    (req, res) => run(
        res,
        () => events.update(req.params.eventId, req.body, req.user.id)
    )
);

// Admin: publish, archive, or return to draft
router.patch(
    '/:eventId/status',
    requireAuth,
    requireCommunityAdmin,
    (req, res) => run(
        res,
        () => events.setStatus(
            req.params.eventId,
            req.body?.status,
            req.user.id
        )
    )
);

// Archive instead of hard deletion to preserve records
router.delete(
    '/:eventId',
    requireAuth,
    requireCommunityAdmin,
    (req, res) => run(
        res,
        () => events.setStatus(req.params.eventId, 'archived', req.user.id)
    )
);

// Public: one published event
router.get('/:eventId', (req, res) => {
    return run(res, () => events.getPublished(req.params.eventId));
});

module.exports = router;
