const path = require('node:path');

require('dotenv').config();

const defaultDbPath = process.env.VERCEL
  ? path.join('/tmp', 'sms.db')
  : path.join(__dirname, '..', '..', 'data', 'sms.db');

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || 'sms-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  dbPath: process.env.DB_PATH || defaultDbPath,
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10
};

module.exports = config;
