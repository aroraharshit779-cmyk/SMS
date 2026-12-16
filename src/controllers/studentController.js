const {
  parseStrictInteger,
  validateStudentInput,
  validateStudentQuery
} = require('../utils/validation');

/**
 * Factory creating student management handlers bound to an SQLite database.
 */
function createStudentController(db) {
  const findStudentByIdStmt = db.prepare('SELECT * FROM students WHERE id = ?');
  const findStudentByEmailStmt = db.prepare('SELECT id FROM students WHERE email = ?');
  const insertStudentStmt = db.prepare(`
    INSERT INTO students (name, email, age, marks, city, department, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const deleteStudentStmt = db.prepare('DELETE FROM students WHERE id = ?');

  function createStudent(req, res, next) {
    try {
      const { errors, data } = validateStudentInput(req.body, { partial: false });
      if (errors.length > 0) {
        return res.status(400).json({ success: false, message: errors[0], errors });
      }

      if (findStudentByEmailStmt.get(data.email)) {
        return res.status(409).json({
          success: false,
          message: 'A student with this email already exists.'
        });
      }

      const result = insertStudentStmt.run(
        data.name,
        data.email,
        data.age,
        data.marks,
        data.city,
        data.department,
        req.user.id
      );

      const student = findStudentByIdStmt.get(result.lastInsertRowid);
      return res.status(201).json({
        success: true,
        message: 'Student created successfully.',
        student
      });
    } catch (err) {
      return next(err);
    }
  }

  function getStudents(req, res, next) {
    try {
      const { errors, filters, sort, pagination } = validateStudentQuery(req.query);
      if (errors.length > 0) {
        return res.status(400).json({ success: false, message: errors[0], errors });
      }

      const conditions = [];
      const params = [];

      if (filters.city !== undefined) {
        conditions.push('LOWER(city) = LOWER(?)');
        params.push(filters.city);
      }

      if (filters.department !== undefined) {
        conditions.push('LOWER(department) = LOWER(?)');
        params.push(filters.department);
      }

      if (filters.search !== undefined) {
        const pattern = `%${filters.search}%`;
        conditions.push('(name LIKE ? OR email LIKE ? OR city LIKE ? OR department LIKE ?)');
        params.push(pattern, pattern, pattern, pattern);
      }

      if (filters.marksGt !== undefined) {
        conditions.push('marks > ?');
        params.push(filters.marksGt);
      }

      if (filters.marksGte !== undefined) {
        conditions.push('marks >= ?');
        params.push(filters.marksGte);
      }

      if (filters.marksLt !== undefined) {
        conditions.push('marks < ?');
        params.push(filters.marksLt);
      }

      if (filters.minAge !== undefined) {
        conditions.push('age >= ?');
        params.push(filters.minAge);
      }

      if (filters.maxAge !== undefined) {
        conditions.push('age <= ?');
        params.push(filters.maxAge);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const orderClause = `ORDER BY ${sort.column} ${sort.direction}, id ASC`;

      const countRow = db.prepare(`SELECT COUNT(*) AS total FROM students ${whereClause}`).get(...params);
      const total = countRow.total;
      const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.limit);
      const offset = (pagination.page - 1) * pagination.limit;

      const students = db
        .prepare(`SELECT * FROM students ${whereClause} ${orderClause} LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, offset);

      return res.status(200).json({
        success: true,
        count: students.length,
        pagination: {
          total,
          page: pagination.page,
          limit: pagination.limit,
          totalPages,
          hasNextPage: pagination.page < totalPages,
          hasPrevPage: pagination.page > 1 && totalPages > 0
        },
        students
      });
    } catch (err) {
      return next(err);
    }
  }

  function getStudentById(req, res) {
    const id = parseStrictInteger(req.params.id);
    if (id === null || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'Student ID must be a positive integer.'
      });
    }

    const student = findStudentByIdStmt.get(id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.'
      });
    }

    return res.status(200).json({
      success: true,
      student
    });
  }

  function updateStudent(req, res, next) {
    try {
      const id = parseStrictInteger(req.params.id);
      if (id === null || id < 1) {
        return res.status(400).json({
          success: false,
          message: 'Student ID must be a positive integer.'
        });
      }

      const existing = findStudentByIdStmt.get(id);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Student not found.'
        });
      }

      const { errors, data } = validateStudentInput(req.body, { partial: true });
      if (errors.length > 0) {
        return res.status(400).json({ success: false, message: errors[0], errors });
      }

      if (data.email !== undefined) {
        const emailOwner = findStudentByEmailStmt.get(data.email);
        if (emailOwner && emailOwner.id !== id) {
          return res.status(409).json({
            success: false,
            message: 'Another student with this email already exists.'
          });
        }
      }

      const assignments = [];
      const values = [];
      for (const [key, value] of Object.entries(data)) {
        assignments.push(`${key} = ?`);
        values.push(value);
      }
      assignments.push("updated_at = datetime('now')");
      values.push(id);

      db.prepare(`UPDATE students SET ${assignments.join(', ')} WHERE id = ?`).run(...values);

      const updatedStudent = findStudentByIdStmt.get(id);
      return res.status(200).json({
        success: true,
        message: 'Student updated successfully.',
        student: updatedStudent
      });
    } catch (err) {
      return next(err);
    }
  }

  function deleteStudent(req, res) {
    const id = parseStrictInteger(req.params.id);
    if (id === null || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'Student ID must be a positive integer.'
      });
    }

    const existing = findStudentByIdStmt.get(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.'
      });
    }

    deleteStudentStmt.run(id);
    return res.status(200).json({
      success: true,
      message: 'Student deleted successfully.',
      student: existing
    });
  }

  return {
    createStudent,
    getStudents,
    getStudentById,
    updateStudent,
    deleteStudent
  };
}

module.exports = { createStudentController };
