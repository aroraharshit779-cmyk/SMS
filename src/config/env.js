const path = require('node:path');

require('dotenv').config();

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || 'sms-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'sms.db'),
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10
};

module.exports = config;
