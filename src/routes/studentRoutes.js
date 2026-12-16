const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { createStudentController } = require('../controllers/studentController');

function createStudentRouter(db) {
  const router = express.Router();
  const controller = createStudentController(db);

  // All student routes require valid JWT authentication
  router.use(authenticate);

  // Admin & Student can view records
  router.get('/', authorizeRoles('admin', 'student'), controller.getStudents);
  router.get('/:id', authorizeRoles('admin', 'student'), controller.getStudentById);

  // Only Admin can create, update, or delete student records
  router.post('/', authorizeRoles('admin'), controller.createStudent);
  router.put('/:id', authorizeRoles('admin'), controller.updateStudent);
  router.patch('/:id', authorizeRoles('admin'), controller.updateStudent);
  router.delete('/:id', authorizeRoles('admin'), controller.deleteStudent);

  return router;
}

module.exports = { createStudentRouter };
