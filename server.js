const express = require('express');
const config = require('./src/config/env');
const { createDatabase } = require('./src/db/database');
const { createApp } = require('./src/app');

const db = createDatabase(config.dbPath);
const app = createApp(db);

// Keep explicit express reference for framework entrypoint detection
void express;

if (require.main === module) {
  const server = app.listen(config.port, () => {
    console.log(`Student Management System API running on http://localhost:${config.port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down gracefully...`);
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = app;
