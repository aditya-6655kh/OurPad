const db = require('./db');

let createTablesQuery = `
    create table if not exists users (
        id UUID primary key default gen_random_uuid(), 
        username varchar(255) not null unique,
        email varchar(255) not null unique,
        password_hash varchar(255) not null,
        created_at timestamp default current_timestamp
    );
    
    create table if not exists notes (
        notes_id UUID primary key default gen_random_uuid(),
        user_id UUID not null references users(id) on delete cascade,
        title varchar(255) default 'Untitled Note',
        content JSONB default '{}'::jsonb,
        yjs_state BYTEA,
        created_at timestamp default current_timestamp,
        updated_at timestamp default current_timestamp
    );

    create INDEX if not exists idx_notes_user_id ON notes(user_id);
`;

async function initDB() {
    try {
        await db.query(createTablesQuery);
        await db.query(require('fs').readFileSync(require('path').join(__dirname, '../migrations/add_note_members.sql'), 'utf8'));
        console.log("Tables created successfully");
        process.exit(0);
    } catch (err) {
        console.error("Error creating tables:", err);
        process.exit(1);
    }
}

initDB();