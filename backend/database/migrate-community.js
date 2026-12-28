const db = require('./database');

try {
    db.transaction(() => {

        // Separate community permissions from store permissions.
        const userColumns = db.prepare(
            'PRAGMA table_info(users)'
        ).all();

        if (!userColumns.some(column => column.name === 'community_role')) {
            db.exec(`
                ALTER TABLE users
                ADD COLUMN community_role TEXT NOT NULL DEFAULT 'member'
                CHECK(community_role IN ('member', 'moderator'))
            `);
            console.log('ADDED: users.community_role');
        }

        // Community posts.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                content TEXT NOT NULL,
                image_path TEXT,
                status TEXT NOT NULL DEFAULT 'published'
                    CHECK(status IN ('published', 'hidden', 'deleted')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_posts_user
            ON community_posts(user_id);

            CREATE INDEX IF NOT EXISTS idx_community_posts_status_created
            ON community_posts(status, created_at);
        `);

        // Comments and replies.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                parent_id INTEGER,
                content TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'published'
                    CHECK(status IN ('published', 'hidden', 'deleted')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(post_id) REFERENCES community_posts(id),
                FOREIGN KEY(user_id) REFERENCES users(id),
                FOREIGN KEY(parent_id) REFERENCES community_comments(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_comments_post
            ON community_comments(post_id, created_at);

            CREATE INDEX IF NOT EXISTS idx_community_comments_parent
            ON community_comments(parent_id);
        `);

        // One like per user per post.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_likes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(post_id, user_id),
                FOREIGN KEY(post_id) REFERENCES community_posts(id),
                FOREIGN KEY(user_id) REFERENCES users(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_likes_user
            ON community_likes(user_id);
        `);

        // User reports.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reporter_id INTEGER NOT NULL,
                post_id INTEGER,
                comment_id INTEGER,
                reason TEXT NOT NULL,
                details TEXT,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK(status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
                reviewed_by INTEGER,
                reviewed_at TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CHECK(
                    (post_id IS NOT NULL AND comment_id IS NULL)
                    OR
                    (post_id IS NULL AND comment_id IS NOT NULL)
                ),
                FOREIGN KEY(reporter_id) REFERENCES users(id),
                FOREIGN KEY(post_id) REFERENCES community_posts(id),
                FOREIGN KEY(comment_id) REFERENCES community_comments(id),
                FOREIGN KEY(reviewed_by) REFERENCES users(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_reports_status
            ON community_reports(status, created_at);
        `);

        // Official events, tournaments and game updates.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                image_path TEXT,
                event_type TEXT NOT NULL DEFAULT 'event'
                    CHECK(event_type IN (
                        'event',
                        'tournament',
                        'collaboration',
                        'hero',
                        'skin',
                        'update',
                        'seasonal'
                    )),
                starts_at TEXT,
                ends_at TEXT,
                rewards TEXT,
                status TEXT NOT NULL DEFAULT 'draft'
                    CHECK(status IN ('draft', 'published', 'archived')),
                source_url TEXT,
                created_by INTEGER NOT NULL,
                updated_by INTEGER,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CHECK(
                    starts_at IS NULL
                    OR ends_at IS NULL
                    OR ends_at >= starts_at
                ),
                FOREIGN KEY(created_by) REFERENCES users(id),
                FOREIGN KEY(updated_by) REFERENCES users(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_events_status_dates
            ON community_events(status, starts_at, ends_at);
        `);

        // Moderation audit trail.
        db.exec(`
            CREATE TABLE IF NOT EXISTS community_moderation_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                moderator_id INTEGER NOT NULL,
                target_type TEXT NOT NULL
                    CHECK(target_type IN ('post', 'comment', 'report', 'event')),
                target_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                reason TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(moderator_id) REFERENCES users(id)
            );

            CREATE INDEX IF NOT EXISTS idx_community_moderation_target
            ON community_moderation_logs(target_type, target_id);
        `);

    })();

    console.log('COMMUNITY DATABASE MIGRATION: SUCCESS');

    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name LIKE 'community_%'
        ORDER BY name
    `).all();

    console.log('Community tables:', tables.map(row => row.name).join(', '));

    const role = db.prepare(`
        SELECT name, type, dflt_value
        FROM pragma_table_info('users')
        WHERE name IN ('role', 'community_role')
    `).all();

    console.log('User roles:', JSON.stringify(role));

} catch (error) {
    console.error('COMMUNITY MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
