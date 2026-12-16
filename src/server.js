const app = require('../server');
const config = require('./config/env');

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Student Management System API running on http://localhost:${config.port}`);
  });
}

module.exports = app;
