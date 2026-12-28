const db = require('../database/database');

const TYPES = [
    'event',
    'tournament',
    'collaboration',
    'hero',
    'skin',
    'update',
    'seasonal'
];

const STATUSES = ['draft', 'published', 'archived'];

function fail(message) {
    throw new Error(message);
}

function validId(value) {
    return /^[1-9]\d*$/.test(String(value)) &&
        Number.isSafeInteger(Number(value));
}

function validateDate(value, field) {
    if (value === undefined || value === null || value === '') {
        return null;
    }

    if (typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
        !Number.isFinite(Date.parse(value))) {
        fail('INVALID_EVENT_DATE');
    }

    return new Date(value).toISOString();
}

function validate(data, partial = false) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        fail('INVALID_EVENT_DATA');
    }

    const result = {};

    if (!partial || data.title !== undefined) {
        if (typeof data.title !== 'string' ||
            data.title.trim().length < 3 ||
            data.title.trim().length > 120) {
            fail('INVALID_EVENT_TITLE');
        }
        result.title = data.title.trim();
    }

    if (!partial || data.description !== undefined) {
        if (typeof data.description !== 'string' ||
            !data.description.trim() ||
            data.description.trim().length > 5000) {
            fail('INVALID_EVENT_DESCRIPTION');
        }
        result.description = data.description.trim();
    }

    if (!partial || data.event_type !== undefined) {
        const type = data.event_type || 'event';
        if (!TYPES.includes(type)) fail('INVALID_EVENT_TYPE');
        result.event_type = type;
    }

    if (data.starts_at !== undefined || !partial) {
        result.starts_at = validateDate(data.starts_at, 'starts_at');
    }

    if (data.ends_at !== undefined || !partial) {
        result.ends_at = validateDate(data.ends_at, 'ends_at');
    }

    if (result.starts_at && result.ends_at &&
        Date.parse(result.ends_at) < Date.parse(result.starts_at)) {
        fail('INVALID_EVENT_DATE_RANGE');
    }

    if (data.rewards !== undefined || !partial) {
        if (data.rewards !== undefined &&
            data.rewards !== null &&
            (typeof data.rewards !== 'string' ||
             data.rewards.length > 2000)) {
            fail('INVALID_EVENT_REWARDS');
        }
        result.rewards = data.rewards || null;
    }

    if (data.source_url !== undefined || !partial) {
        const url = data.source_url || null;

        if (url !== null) {
            if (typeof url !== 'string' || url.length > 1000) {
                fail('INVALID_EVENT_SOURCE');
            }

            let parsed;
            try {
                parsed = new URL(url);
            } catch {
                fail('INVALID_EVENT_SOURCE');
            }

            if (!['http:', 'https:'].includes(parsed.protocol)) {
                fail('INVALID_EVENT_SOURCE');
            }
        }

        result.source_url = url;
    }

    return result;
}

function listPublished(limit = 30) {
    const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 50);

    return db.prepare(`
        SELECT id, title, description, image_path, event_type,
               starts_at, ends_at, rewards, source_url, created_at
        FROM community_events
        WHERE status = 'published'
        ORDER BY
            CASE WHEN starts_at IS NULL THEN 1 ELSE 0 END,
            starts_at ASC,
            id DESC
        LIMIT ?
    `).all(safeLimit);
}

function listAdmin(limit = 100) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);

    return db.prepare(`
        SELECT *
        FROM community_events
        ORDER BY updated_at DESC, id DESC
        LIMIT ?
    `).all(safeLimit);
}

function getPublished(id) {
    if (!validId(id)) fail('INVALID_ID');

    return db.prepare(`
        SELECT id, title, description, image_path, event_type,
               starts_at, ends_at, rewards, source_url, created_at
        FROM community_events
        WHERE id = ? AND status = 'published'
    `).get(Number(id)) || null;
}

function create(data, actorId) {
    const values = validate(data);

    const result = db.prepare(`
        INSERT INTO community_events (
            title, description, event_type,
            starts_at, ends_at, rewards, source_url,
            status, created_by, updated_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
    `).run(
        values.title,
        values.description,
        values.event_type,
        values.starts_at,
        values.ends_at,
        values.rewards,
        values.source_url,
        actorId,
        actorId
    );

    return db.prepare(
        'SELECT * FROM community_events WHERE id = ?'
    ).get(result.lastInsertRowid);
}

function update(id, data, actorId) {
    if (!validId(id)) fail('INVALID_ID');

    const current = db.prepare(
        'SELECT * FROM community_events WHERE id = ?'
    ).get(Number(id));

    if (!current) return null;

    const values = validate(data, true);
    const merged = { ...current, ...values };

    if (merged.starts_at && merged.ends_at &&
        Date.parse(merged.ends_at) < Date.parse(merged.starts_at)) {
        fail('INVALID_EVENT_DATE_RANGE');
    }

    const allowed = [
        'title',
        'description',
        'event_type',
        'starts_at',
        'ends_at',
        'rewards',
        'source_url'
    ];

    const fields = allowed.filter(key => values[key] !== undefined);

    if (fields.length === 0) return current;

    const sql = fields.map(key => `${key} = @${key}`).join(', ');

    db.prepare(`
        UPDATE community_events
        SET ${sql}, updated_by = @actorId,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = @id
    `).run({
        ...values,
        actorId,
        id: Number(id)
    });

    return db.prepare(
        'SELECT * FROM community_events WHERE id = ?'
    ).get(Number(id));
}

function setStatus(id, status, actorId) {
    if (!validId(id)) fail('INVALID_ID');
    if (!STATUSES.includes(status)) fail('INVALID_EVENT_STATUS');

    const result = db.prepare(`
        UPDATE community_events
        SET status = ?,
            updated_by = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(status, actorId, Number(id));

    if (!result.changes) return null;

    return db.prepare(
        'SELECT * FROM community_events WHERE id = ?'
    ).get(Number(id));
}

module.exports = {
    listPublished,
    listAdmin,
    getPublished,
    create,
    update,
    setStatus
};
