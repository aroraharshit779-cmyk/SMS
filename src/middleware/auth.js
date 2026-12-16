const jwt = require('jsonwebtoken');
const config = require('../config/env');

/**
 * Verifies the Bearer JWT from the Authorization header and attaches req.user.
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Provide a valid Bearer token.'
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication token is missing.'
    });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role
    };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError'
      ? 'Authentication token has expired.'
      : 'Invalid authentication token.';
    return res.status(401).json({ success: false, message });
  }
}

/**
 * Restricts route access to users whose role is included in allowedRoles.
 * @param {...string} allowedRoles
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`
      });
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles
};
