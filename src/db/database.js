const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Opens an SQLite database and ensures the users and students schema exists.
 * @param {string} dbPath Path to the SQLite file or ':memory:'.
 * @returns {DatabaseSync} Initialized SQLite database instance.
 */
function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'student')) DEFAULT 'student',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      age INTEGER NOT NULL CHECK (age > 0 AND age <= 150),
      marks REAL NOT NULL CHECK (marks >= 0),
      city TEXT NOT NULL,
      department TEXT NOT NULL,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_students_city ON students(city);
    CREATE INDEX IF NOT EXISTS idx_students_department ON students(department);
    CREATE INDEX IF NOT EXISTS idx_students_marks ON students(marks);
    CREATE INDEX IF NOT EXISTS idx_students_age ON students(age);
  `);

  return db;
}

module.exports = { createDatabase };
