const express = require('express');
const cors = require('cors');
const { createAuthRouter } = require('./routes/authRoutes');
const { createStudentRouter } = require('./routes/studentRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

/**
 * Creates and configures the Express application instance.
 * @param {import('node:sqlite').DatabaseSync} db Initialized SQLite database.
 */
function createApp(db) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      name: 'Student Management System API',
      health: '/api/health'
    });
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ success: true, status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/students', createStudentRouter(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
