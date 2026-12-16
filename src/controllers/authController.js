const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { validateRegisterInput, validateLoginInput } = require('../utils/validation');

function issueToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

/**
 * Factory creating authentication route handlers bound to an SQLite database.
 */
function createAuthController(db) {
  const findUserByEmailStmt = db.prepare(
    'SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?'
  );
  const findUserByIdStmt = db.prepare(
    'SELECT id, name, email, role, created_at FROM users WHERE id = ?'
  );
  const insertUserStmt = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );

  async function register(req, res, next) {
    try {
      const { errors, data } = validateRegisterInput(req.body);
      if (errors.length > 0) {
        return res.status(400).json({ success: false, message: errors[0], errors });
      }

      const existing = findUserByEmailStmt.get(data.email);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'A user with this email already exists.'
        });
      }

      const passwordHash = await bcrypt.hash(data.password, config.bcryptSaltRounds);
      const result = insertUserStmt.run(data.name, data.email, passwordHash, data.role);
      const user = findUserByIdStmt.get(result.lastInsertRowid);
      const token = issueToken(user);

      return res.status(201).json({
        success: true,
        message: 'User registered successfully.',
        user,
        token
      });
    } catch (err) {
      return next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const { errors, data } = validateLoginInput(req.body);
      if (errors.length > 0) {
        return res.status(400).json({ success: false, message: errors[0], errors });
      }

      const userRecord = findUserByEmailStmt.get(data.email);
      if (!userRecord) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.'
        });
      }

      const passwordMatches = await bcrypt.compare(data.password, userRecord.password_hash);
      if (!passwordMatches) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.'
        });
      }

      const user = {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        created_at: userRecord.created_at
      };
      const token = issueToken(user);

      return res.status(200).json({
        success: true,
        message: 'Login successful.',
        token,
        user
      });
    } catch (err) {
      return next(err);
    }
  }

  function getProfile(req, res) {
    const user = findUserByIdStmt.get(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    return res.status(200).json({
      success: true,
      user
    });
  }

  return {
    register,
    login,
    getProfile
  };
}

module.exports = { createAuthController };
