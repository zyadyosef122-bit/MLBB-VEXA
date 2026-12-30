const db = require('./database');

function hasColumn(table, column) {
    return db.prepare(`PRAGMA table_info(${table})`)
        .all()
        .some(item => item.name === column);
}

try {
    db.transaction(() => {
        const additions = [
            ['username', 'TEXT'],
            ['display_name', 'TEXT'],
            ['bio', 'TEXT'],
            ['avatar_path', 'TEXT']
        ];

        for (const [column, type] of additions) {
            if (!hasColumn('users', column)) {
                db.exec(`ALTER TABLE users ADD COLUMN ${column} ${type}`);
                console.log('ADDED users.' + column);
            }
        }

        const users = db.prepare(`
            SELECT id, email, username, display_name
            FROM users
            ORDER BY id ASC
        `).all();

        const update = db.prepare(`
            UPDATE users
            SET username = ?,
                display_name = COALESCE(NULLIF(display_name, ''), ?)
            WHERE id = ?
        `);

        const used = new Set(
            users
                .map(user => user.username)
                .filter(Boolean)
                .map(name => name.toLowerCase())
        );

        for (const user of users) {
            if (user.username) {
                if (!user.display_name) {
                    update.run(
                        user.username,
                        user.username,
                        user.id
                    );
                }
                continue;
            }

            const localPart = String(user.email || '')
                .split('@')[0]
                .toLowerCase();

            let base = localPart
                .normalize('NFKD')
                .replace(/[^a-z0-9_]/g, '')
                .slice(0, 18);

            if (base.length < 3) {
                base = 'member';
            }

            let username = base;
            let suffix = 1;

            while (used.has(username.toLowerCase())) {
                username = `${base}${suffix++}`;
            }

            used.add(username.toLowerCase());
            update.run(username, username, user.id);
        }

        db.exec(`
            CREATE UNIQUE INDEX IF NOT EXISTS
            idx_users_username_unique
            ON users(username COLLATE NOCASE);
        `);
    })();

    console.log('PROFILE MIGRATION: SUCCESS');

    console.log(
        'PROFILE COLUMNS:',
        db.prepare('PRAGMA table_info(users)')
            .all()
            .map(column => column.name)
            .filter(name => [
                'username',
                'display_name',
                'bio',
                'avatar_path'
            ].includes(name))
    );



} catch (error) {
    console.error('PROFILE MIGRATION FAILED:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
