'use strict';

const express = require('express');
const router = express.Router();
const db = require('../database/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.use(requireAuth);

function fail(res, status, error) {
  return res.status(status).json({ success: false, error });
}

function audit(requestId, actorId, action, details = null) {
  db.prepare(`
    INSERT INTO mediation_audit_logs
      (request_id, actor_id, action, details)
    VALUES (?, ?, ?, ?)
  `).run(requestId, actorId, action, details);
}

function getRequest(id) {
  return db.prepare(`
    SELECT r.*,
      p.content AS post_content,
      buyer.username AS buyer_username,
      seller.username AS seller_username,
      mediator.username AS mediator_username
    FROM mediation_requests r
    JOIN community_posts p ON p.id = r.post_id
    JOIN users buyer ON buyer.id = r.buyer_id
    JOIN users seller ON seller.id = r.seller_id
    LEFT JOIN users mediator ON mediator.id = r.mediator_id
    WHERE r.id = ?
  `).get(id);
}

function isParticipant(row, userId) {
  return row && (
    Number(row.buyer_id) === Number(userId) ||
    Number(row.seller_id) === Number(userId) ||
    Number(row.mediator_id) === Number(userId)
  );
}

router.get('/mine', (req, res) => {
  const rows = db.prepare(`
    SELECT r.*,
      p.content AS post_content,
      buyer.username AS buyer_username,
      seller.username AS seller_username,
      mediator.username AS mediator_username
    FROM mediation_requests r
    JOIN community_posts p ON p.id = r.post_id
    JOIN users buyer ON buyer.id = r.buyer_id
    JOIN users seller ON seller.id = r.seller_id
    LEFT JOIN users mediator ON mediator.id = r.mediator_id
    WHERE r.buyer_id = ? OR r.seller_id = ? OR r.mediator_id = ?
    ORDER BY r.created_at DESC
  `).all(req.user.id, req.user.id, req.user.id);

  res.json({
    success: true,
    requests: rows.map(row => ({
      ...row,
      viewer_role:
        Number(row.buyer_id) === Number(req.user.id) ? 'buyer' :
        Number(row.seller_id) === Number(req.user.id) ? 'seller' :
        Number(row.mediator_id) === Number(req.user.id) ? 'mediator' : null
    }))
  });
});

router.post('/requests', (req, res) => {
  const postId = Number(req.body?.post_id);

  if (!Number.isSafeInteger(postId) || postId < 1) {
    return fail(res, 400, 'INVALID_POST_ID');
  }

  const post = db.prepare(`
    SELECT id, user_id, status, mediation_enabled
    FROM community_posts
    WHERE id = ?
  `).get(postId);

  if (!post || post.status !== 'published') {
    return fail(res, 404, 'POST_NOT_FOUND');
  }

  if (post.mediation_enabled !== 1) {
    return fail(res, 403, 'MEDIATION_NOT_ENABLED');
  }

  if (Number(post.user_id) === Number(req.user.id)) {
    return fail(res, 400, 'CANNOT_REQUEST_MEDIATION_ON_OWN_POST');
  }

  try {
    const result = db.prepare(`
      INSERT INTO mediation_requests
        (post_id, buyer_id, seller_id)
      VALUES (?, ?, ?)
    `).run(postId, req.user.id, post.user_id);

    const id = Number(result.lastInsertRowid);
    audit(id, req.user.id, 'request_created');

    res.status(201).json({
      success: true,
      request: getRequest(id)
    });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      return fail(res, 409, 'ACTIVE_REQUEST_ALREADY_EXISTS');
    }
    console.error(error);
    return fail(res, 500, 'MEDIATION_REQUEST_FAILED');
  }
});

router.patch('/requests/:id/seller-decision', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return fail(res, 400, 'INVALID_REQUEST_ID');
  const decision = req.body?.decision;
  const row = getRequest(id);

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (Number(row.seller_id) !== Number(req.user.id)) return fail(res, 403, 'SELLER_ONLY');
  if (row.status !== 'pending_seller') {
    return fail(res, 409, 'INVALID_REQUEST_STATUS');
  }
  if (!['accept', 'reject'].includes(decision)) {
    return fail(res, 400, 'INVALID_DECISION');
  }

  const status = decision === 'accept'
    ? 'pending_mediator'
    : 'seller_rejected';

  db.prepare(`
    UPDATE mediation_requests
    SET status = ?, seller_response_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(status, id);

  audit(id, req.user.id, 'seller_' + decision);
  res.json({ success: true, request: getRequest(id) });
});

router.patch('/requests/:id/mediator-decision', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return fail(res, 400, 'INVALID_REQUEST_ID');
  const row = getRequest(id);

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (Number(row.mediator_id) !== Number(req.user.id)) {
    return fail(res, 403, 'ASSIGNED_MEDIATOR_ONLY');
  }
  if (row.status !== 'mediator_assigned') {
    return fail(res, 409, 'INVALID_REQUEST_STATUS');
  }
  if (req.body?.decision !== 'accept') {
    return fail(res, 400, 'INVALID_DECISION');
  }

  db.prepare(`
    UPDATE mediation_requests
    SET status = 'in_progress',
        mediator_response_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  audit(id, req.user.id, 'mediator_accepted');
  res.json({ success: true, request: getRequest(id) });
});

router.get('/requests/:id/messages', (req, res) => {
  const id = Number(req.params.id);
  const row = getRequest(id);

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (!isParticipant(row, req.user.id)) {
    return fail(res, 403, 'NOT_AUTHORIZED');
  }

  const messages = db.prepare(`
    SELECT m.id, m.sender_id, m.message, m.created_at,
           u.username AS sender_username
    FROM mediation_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.request_id = ?
    ORDER BY m.id ASC
    LIMIT 300
  `).all(id);

  res.json({ success: true, messages });
});

router.post('/requests/:id/messages', (req, res) => {
  const id = Number(req.params.id);
  const row = getRequest(id);
  const message = typeof req.body?.message === 'string'
    ? req.body.message.trim()
    : '';

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (!isParticipant(row, req.user.id)) {
    return fail(res, 403, 'NOT_AUTHORIZED');
  }
  if (row.status !== 'in_progress') {
    return fail(res, 409, 'CHAT_NOT_ACTIVE');
  }
  if (!message || message.length > 2000) {
    return fail(res, 400, 'INVALID_MESSAGE');
  }

  const result = db.prepare(`
    INSERT INTO mediation_messages (request_id, sender_id, message)
    VALUES (?, ?, ?)
  `).run(id, req.user.id, message);

  audit(id, req.user.id, 'message_sent');
  res.status(201).json({
    success: true,
    message: db.prepare(`
      SELECT id, sender_id, message, created_at
      FROM mediation_messages WHERE id = ?
    `).get(Number(result.lastInsertRowid))
  });
});


router.get('/admin/posts', requireAdmin, (req, res) => {
  const posts = db.prepare(`
    SELECT p.id, p.content, p.user_id, p.status,
           p.mediation_enabled, p.created_at,
           u.username AS author_username
    FROM community_posts p
    JOIN users u ON u.id = p.user_id
    WHERE p.status = 'published'
    ORDER BY p.created_at DESC
    LIMIT 300
  `).all();

  res.json({ success: true, posts });
});

router.get('/admin/requests', requireAdmin, (req, res) => {
  const requests = db.prepare(`
    SELECT r.*,
      p.content AS post_content,
      buyer.username AS buyer_username,
      seller.username AS seller_username,
      mediator.username AS mediator_username
    FROM mediation_requests r
    JOIN community_posts p ON p.id = r.post_id
    JOIN users buyer ON buyer.id = r.buyer_id
    JOIN users seller ON seller.id = r.seller_id
    LEFT JOIN users mediator ON mediator.id = r.mediator_id
    ORDER BY r.created_at DESC
    LIMIT 300
  `).all();

  res.json({ success: true, requests });
});

router.get('/admin/mediators', requireAdmin, (req, res) => {
  const mediators = db.prepare(`
    SELECT id, username, display_name
    FROM users
    WHERE community_role = 'moderator'
      AND role != 'admin'
    ORDER BY username COLLATE NOCASE
  `).all();

  res.json({ success: true, mediators });
});

router.patch('/admin/posts/:postId/eligibility', requireAdmin, (req, res) => {
  const postId = Number(req.params.postId);
  const enabled = req.body?.enabled;

  if (!Number.isSafeInteger(postId) || postId < 1) {
    return fail(res, 400, 'INVALID_POST_ID');
  }
  if (typeof enabled !== 'boolean') {
    return fail(res, 400, 'INVALID_ENABLED_VALUE');
  }

  const result = db.prepare(`
    UPDATE community_posts
    SET mediation_enabled = ?
    WHERE id = ?
  `).run(enabled ? 1 : 0, postId);

  if (!result.changes) return fail(res, 404, 'POST_NOT_FOUND');

  res.json({ success: true, post_id: postId, mediation_enabled: enabled });
});

router.patch('/admin/requests/:id/assign', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const mediatorId = Number(req.body?.mediator_id);
  const row = getRequest(id);

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (row.status !== 'pending_mediator') {
    return fail(res, 409, 'INVALID_REQUEST_STATUS');
  }
  if (!Number.isSafeInteger(mediatorId) || mediatorId < 1) {
    return fail(res, 400, 'INVALID_MEDIATOR_ID');
  }
  if ([Number(row.buyer_id), Number(row.seller_id)].includes(mediatorId)) {
    return fail(res, 400, 'MEDIATOR_CANNOT_BE_PARTICIPANT');
  }

  const mediator = db.prepare(`
    SELECT id FROM users
    WHERE id = ? AND community_role = 'moderator'
      AND role != 'admin'
  `).get(mediatorId);

  if (!mediator) return fail(res, 400, 'MEDIATOR_NOT_ELIGIBLE');

  db.prepare(`
    UPDATE mediation_requests
    SET mediator_id = ?, status = 'mediator_assigned',
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(mediatorId, id);

  audit(id, req.user.id, 'mediator_assigned', String(mediatorId));
  res.json({ success: true, request: getRequest(id) });
});

router.patch('/admin/requests/:id/close', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  const row = getRequest(id);

  if (!row) return fail(res, 404, 'REQUEST_NOT_FOUND');
  if (!['completed', 'cancelled'].includes(status)) {
    return fail(res, 400, 'INVALID_CLOSE_STATUS');
  }
  if (['completed', 'cancelled', 'seller_rejected'].includes(row.status)) {
    return fail(res, 409, 'REQUEST_ALREADY_CLOSED');
  }

  db.prepare(`
    UPDATE mediation_requests
    SET status = ?, updated_at = CURRENT_TIMESTAMP,
        completed_at = CASE WHEN ? = 'completed'
          THEN CURRENT_TIMESTAMP ELSE completed_at END
    WHERE id = ?
  `).run(status, status, id);

  audit(id, req.user.id, 'admin_' + status);
  res.json({ success: true, request: getRequest(id) });
});

module.exports = router;
