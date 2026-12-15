CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body BLOB NOT NULL,
    rev INTEGER NOT NULL DEFAULT 1,
    latest INTEGER REFERENCES drafts(number),
    updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner);
CREATE TABLE IF NOT EXISTS collaborators (
    project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    member TEXT NOT NULL,
    editing INTEGER NOT NULL CHECK(editing IN (0,1)),
    PRIMARY KEY(project,member)
);
CREATE INDEX IF NOT EXISTS member_projects ON collaborators(member);
CREATE TABLE IF NOT EXISTS media (
    project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    digest TEXT NOT NULL,
    mime TEXT NOT NULL,
    label TEXT NOT NULL,
    content BLOB NOT NULL,
    PRIMARY KEY(project,digest)
);
CREATE TABLE IF NOT EXISTS submissions (
    draft INTEGER PRIMARY KEY REFERENCES drafts(number),
    project TEXT NOT NULL REFERENCES projects(id),
    revision INTEGER NOT NULL,
    document BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS design_releases (
    id TEXT NOT NULL, version INTEGER NOT NULL, document BLOB NOT NULL,
    PRIMARY KEY(id,version),
    FOREIGN KEY(id,version) REFERENCES releases(id,version)
);

-- Bounded log per active draft. Immutable review and release documents stay standalone.
CREATE TABLE IF NOT EXISTS draft_base (
    project TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    checkpoint BLOB NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS draft_delta (
    project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    rev INTEGER NOT NULL,
    patch BLOB NOT NULL,
    PRIMARY KEY(project,rev)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS draft_tip (
    project TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    digest BLOB NOT NULL
) WITHOUT ROWID;
