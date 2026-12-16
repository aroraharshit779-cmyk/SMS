const express = require('express');
const { authenticate } = require('../middleware/auth');
const { createAuthController } = require('../controllers/authController');

function createAuthRouter(db) {
  const router = express.Router();
  const controller = createAuthController(db);

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.get('/me', authenticate, controller.getProfile);

  return router;
}

module.exports = { createAuthRouter };
