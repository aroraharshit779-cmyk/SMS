const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = ['admin', 'student'];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseStrictNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseStrictInteger(value) {
  const num = parseStrictNumber(value);
  return num !== null && Number.isInteger(num) ? num : null;
}

/**
 * Validates registration request payload.
 */
function validateRegisterInput(rawBody) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {};
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;
  const role = body.role === undefined ? 'student' : String(body.role).trim().toLowerCase();

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('A valid email is required.');
  }

  if (typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be a string with at least 6 characters.');
  }

  if (!VALID_ROLES.includes(role)) {
    errors.push(`Role must be one of: ${VALID_ROLES.join(', ')}.`);
  }

  return {
    errors,
    data: { name, email, password, role }
  };
}

/**
 * Validates login request payload.
 */
function validateLoginInput(rawBody) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {};
  const errors = [];
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('A valid email is required.');
  }

  if (typeof password !== 'string' || password.length === 0) {
    errors.push('Password is required.');
  }

  return {
    errors,
    data: { email, password }
  };
}

/**
 * Validates student creation or update payload.
 * @param {object} body Request body
 * @param {{ partial?: boolean }} [options]
 */
function validateStudentInput(rawBody, { partial = false } = {}) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {};
  const errors = [];
  const data = {};

  const hasField = (key) => Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined;

  if (!partial || hasField('name')) {
    if (!isNonEmptyString(body.name)) {
      errors.push('Name is required and must be a non-empty string.');
    } else {
      data.name = body.name.trim();
    }
  }

  if (!partial || hasField('email')) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !EMAIL_REGEX.test(email)) {
      errors.push('A valid email is required.');
    } else {
      data.email = email;
    }
  }

  if (!partial || hasField('age')) {
    const age = parseStrictInteger(body.age);
    if (age === null || age < 1 || age > 150) {
      errors.push('Age must be an integer between 1 and 150.');
    } else {
      data.age = age;
    }
  }

  if (!partial || hasField('marks')) {
    const marks = parseStrictNumber(body.marks);
    if (marks === null || marks < 0) {
      errors.push('Marks must be a non-negative number.');
    } else {
      data.marks = marks;
    }
  }

  if (!partial || hasField('city')) {
    if (!isNonEmptyString(body.city)) {
      errors.push('City is required and must be a non-empty string.');
    } else {
      data.city = body.city.trim();
    }
  }

  if (!partial || hasField('department')) {
    if (!isNonEmptyString(body.department)) {
      errors.push('Department is required and must be a non-empty string.');
    } else {
      data.department = body.department.trim();
    }
  }

  if (partial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('At least one student field (name, email, age, marks, city, department) must be provided.');
  }

  return { errors, data };
}

/**
 * Parses and validates query parameters for GET /api/students.
 */
function validateStudentQuery(query = {}) {
  const errors = [];
  const filters = {};

  if (isNonEmptyString(query.city)) {
    filters.city = query.city.trim();
  }

  if (isNonEmptyString(query.department)) {
    filters.department = query.department.trim();
  }

  if (isNonEmptyString(query.search)) {
    filters.search = query.search.trim();
  }

  const rawMarksGt = query.marksGt ?? query.minMarks ?? query.marks_gt;
  if (rawMarksGt !== undefined && rawMarksGt !== '') {
    const val = parseStrictNumber(rawMarksGt);
    if (val === null) {
      errors.push('minMarks / marksGt must be a valid number.');
    } else {
      filters.marksGt = val;
    }
  }

  if (query.marksGte !== undefined && query.marksGte !== '') {
    const val = parseStrictNumber(query.marksGte);
    if (val === null) {
      errors.push('marksGte must be a valid number.');
    } else {
      filters.marksGte = val;
    }
  }

  const rawMarksLt = query.marksLt ?? query.maxMarks;
  if (rawMarksLt !== undefined && rawMarksLt !== '') {
    const val = parseStrictNumber(rawMarksLt);
    if (val === null) {
      errors.push('maxMarks / marksLt must be a valid number.');
    } else {
      filters.marksLt = val;
    }
  }

  if (query.minAge !== undefined && query.minAge !== '') {
    const val = parseStrictInteger(query.minAge);
    if (val === null || val < 0) {
      errors.push('minAge must be a non-negative integer.');
    } else {
      filters.minAge = val;
    }
  }

  if (query.maxAge !== undefined && query.maxAge !== '') {
    const val = parseStrictInteger(query.maxAge);
    if (val === null || val < 0) {
      errors.push('maxAge must be a non-negative integer.');
    } else {
      filters.maxAge = val;
    }
  }

  if (filters.minAge !== undefined && filters.maxAge !== undefined && filters.minAge > filters.maxAge) {
    errors.push('minAge cannot be greater than maxAge.');
  }

  // Sorting: supports sortBy=marks&order=asc|desc, sort=asc|desc, sort=marks|-marks
  const allowedSortColumns = {
    marks: 'marks',
    age: 'age',
    name: 'name',
    id: 'id',
    created_at: 'created_at'
  };

  let sortColumn = 'id';
  let sortDirection = 'ASC';

  if (isNonEmptyString(query.sort)) {
    const rawSort = query.sort.trim().toLowerCase();
    if (rawSort === 'asc' || rawSort === 'desc') {
      sortColumn = 'marks';
      sortDirection = rawSort.toUpperCase();
    } else if (rawSort.startsWith('-') && allowedSortColumns[rawSort.slice(1)]) {
      sortColumn = allowedSortColumns[rawSort.slice(1)];
      sortDirection = 'DESC';
    } else if (allowedSortColumns[rawSort]) {
      sortColumn = allowedSortColumns[rawSort];
      sortDirection = 'ASC';
    } else {
      errors.push('Invalid sort parameter. Use asc, desc, marks, -marks, age, -age, name, or -name.');
    }
  }

  if (isNonEmptyString(query.sortBy)) {
    const rawSortBy = query.sortBy.trim().toLowerCase();
    if (!allowedSortColumns[rawSortBy]) {
      errors.push(`Invalid sortBy field. Allowed: ${Object.keys(allowedSortColumns).join(', ')}.`);
    } else {
      sortColumn = allowedSortColumns[rawSortBy];
    }
  }

  const rawOrder = query.order ?? query.sortOrder;
  if (isNonEmptyString(rawOrder)) {
    const normalizedOrder = rawOrder.trim().toLowerCase();
    if (normalizedOrder !== 'asc' && normalizedOrder !== 'desc') {
      errors.push('Sort order must be asc or desc.');
    } else {
      sortDirection = normalizedOrder.toUpperCase();
    }
  }

  // Pagination
  let page = 1;
  let limit = 10;

  if (query.page !== undefined && query.page !== '') {
    const parsedPage = parseStrictInteger(query.page);
    if (parsedPage === null || parsedPage < 1) {
      errors.push('page must be a positive integer.');
    } else {
      page = parsedPage;
    }
  }

  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = parseStrictInteger(query.limit);
    if (parsedLimit === null || parsedLimit < 1 || parsedLimit > 100) {
      errors.push('limit must be an integer between 1 and 100.');
    } else {
      limit = parsedLimit;
    }
  }

  return {
    errors,
    filters,
    sort: { column: sortColumn, direction: sortDirection },
    pagination: { page, limit }
  };
}

module.exports = {
  parseStrictInteger,
  validateRegisterInput,
  validateLoginInput,
  validateStudentInput,
  validateStudentQuery
};
