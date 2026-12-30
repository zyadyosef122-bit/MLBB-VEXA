'use strict';

const db = require('./database');

try {
  const migrate = db.transaction(() => {
    const columns = db.prepare(
      "PRAGMA table_info('community_posts')"
    ).all();

    if (!columns.some(column => column.name === 'mediation_enabled')) {
      db.exec(`
        ALTER TABLE community_posts
        ADD COLUMN mediation_enabled INTEGER NOT NULL DEFAULT 0
        CHECK (mediation_enabled IN (0, 1))
      `);
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS mediation_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL REFERENCES community_posts(id),
        buyer_id INTEGER NOT NULL REFERENCES users(id),
        seller_id INTEGER NOT NULL REFERENCES users(id),
        mediator_id INTEGER REFERENCES users(id),
        status TEXT NOT NULL DEFAULT 'pending_seller'
          CHECK (status IN (
            'pending_seller','seller_rejected','pending_mediator',
            'mediator_assigned','in_progress','completed','cancelled'
          )),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        seller_response_at TEXT,
        mediator_response_at TEXT,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS mediation_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id INTEGER NOT NULL
          REFERENCES mediation_requests(id) ON DELETE CASCADE,
        sender_id INTEGER NOT NULL REFERENCES users(id),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS mediation_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id INTEGER NOT NULL
          REFERENCES mediation_requests(id),
        actor_id INTEGER NOT NULL REFERENCES users(id),
        action TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_mediation_buyer
        ON mediation_requests(buyer_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_mediation_seller
        ON mediation_requests(seller_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_mediation_mediator
        ON mediation_requests(mediator_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_mediation_status
        ON mediation_requests(status, created_at);
      CREATE INDEX IF NOT EXISTS idx_mediation_messages
        ON mediation_messages(request_id, id);

      CREATE UNIQUE INDEX IF NOT EXISTS idx_mediation_one_active_request
        ON mediation_requests(post_id, buyer_id)
        WHERE status IN (
          'pending_seller','pending_mediator',
          'mediator_assigned','in_progress'
        );
    `);
  });

  migrate();
  console.log('MEDIATION DATABASE MIGRATION SUCCESS');
} catch (error) {
  console.error('MEDIATION MIGRATION FAILED:', error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
