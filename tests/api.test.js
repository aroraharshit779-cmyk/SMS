const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const config = require('../src/config/env');
const { createDatabase } = require('../src/db/database');
const { createApp } = require('../src/app');

describe('Student Management System API', () => {
  let db;
  let server;
  let baseUrl;
  let adminToken;
  let studentToken;

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined && typeof options.body !== 'string') {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      body: options.body !== undefined && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body
    });

    const data = await res.json();
    return { status: res.status, data };
  }

  before(async () => {
    db = createDatabase(':memory:');
    const app = createApp(db);
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  it('GET /api/health returns ok', async () => {
    const { status, data } = await request('/api/health');
    assert.equal(status, 200);
    assert.equal(data.success, true);
    assert.equal(data.status, 'ok');
  });

  describe('Authentication & JWT Middleware', () => {
    it('registers an admin user and hashes password with bcrypt', async () => {
      const { status, data } = await request('/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Admin User',
          email: 'admin@school.edu',
          password: 'AdminPassword123',
          role: 'admin'
        }
      });

      assert.equal(status, 201);
      assert.equal(data.success, true);
      assert.equal(data.user.email, 'admin@school.edu');
      assert.equal(data.user.role, 'admin');
      assert.equal(data.user.password_hash, undefined);
      assert.ok(data.token);

      const dbRow = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('admin@school.edu');
      assert.ok(dbRow.password_hash.startsWith('$2'));
      assert.notEqual(dbRow.password_hash, 'AdminPassword123');
    });

    it('registers a student user with default role when role is omitted', async () => {
      const { status, data } = await request('/api/auth/register', {
        method: 'POST',
        body: {
          email: 'student@school.edu',
          password: 'StudentPassword123'
        }
      });

      assert.equal(status, 201);
      assert.equal(data.user.role, 'student');
    });

    it('rejects duplicate registration and invalid inputs', async () => {
      const dup = await request('/api/auth/register', {
        method: 'POST',
        body: {
          email: 'admin@school.edu',
          password: 'AnotherPassword123'
        }
      });
      assert.equal(dup.status, 409);

      const badRole = await request('/api/auth/register', {
        method: 'POST',
        body: {
          email: 'other@school.edu',
          password: 'Password123',
          role: 'superuser'
        }
      });
      assert.equal(badRole.status, 400);
    });

    it('logs in admin and student and issues valid JWTs', async () => {
      const adminLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@school.edu', password: 'AdminPassword123' }
      });
      assert.equal(adminLogin.status, 200);
      assert.ok(adminLogin.data.token);
      adminToken = adminLogin.data.token;

      const studentLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'student@school.edu', password: 'StudentPassword123' }
      });
      assert.equal(studentLogin.status, 200);
      assert.ok(studentLogin.data.token);
      studentToken = studentLogin.data.token;

      const wrongPass = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@school.edu', password: 'WrongPassword' }
      });
      assert.equal(wrongPass.status, 401);
    });

    it('protects routes with authentication middleware', async () => {
      const unauth = await request('/api/students');
      assert.equal(unauth.status, 401);

      const badToken = await request('/api/students', {
        headers: { Authorization: 'Bearer invalid.jwt.token' }
      });
      assert.equal(badToken.status, 401);

      const expiredToken = jwt.sign(
        { sub: 1, email: 'admin@school.edu', role: 'admin' },
        config.jwtSecret,
        { expiresIn: -10 }
      );
      const expiredRes = await request('/api/students', {
        headers: { Authorization: `Bearer ${expiredToken}` }
      });
      assert.equal(expiredRes.status, 401);

      const me = await request('/api/auth/me', {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.equal(me.status, 200);
      assert.equal(me.data.user.email, 'admin@school.edu');
    });
  });

  describe('Student Management, RBAC, Filtering, Sorting & Pagination', () => {
    const sampleStudents = [
      { name: 'Aarav Sharma', email: 'aarav@example.com', age: 20, marks: 92, city: 'Delhi', department: 'Computer Science' },
      { name: 'Priya Verma', email: 'priya@example.com', age: 22, marks: 78, city: 'Mumbai', department: 'Mechanical' },
      { name: 'Rohan Mehta', email: 'rohan@example.com', age: 19, marks: 85, city: 'Delhi', department: 'Electronics' },
      { name: 'Sneha Nair', email: 'sneha@example.com', age: 21, marks: 95, city: 'Bengaluru', department: 'Computer Science' },
      { name: 'Kabir Khan', email: 'kabir@example.com', age: 24, marks: 68, city: 'Mumbai', department: 'Civil' }
    ];

    const createdIds = [];

    it('allows admin to create student records and rejects student role', async () => {
      const forbidden = await request('/api/students', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: sampleStudents[0]
      });
      assert.equal(forbidden.status, 403);

      for (const student of sampleStudents) {
        const res = await request('/api/students', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
          body: student
        });
        assert.equal(res.status, 201);
        assert.equal(res.data.student.name, student.name);
        createdIds.push(res.data.student.id);
      }

      const duplicate = await request('/api/students', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: sampleStudents[0]
      });
      assert.equal(duplicate.status, 409);

      const invalid = await request('/api/students', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { name: '', email: 'bad-email', age: -5, marks: -1, city: '', department: '' }
      });
      assert.equal(invalid.status, 400);
    });

    it('allows student role to read all students and single student by ID', async () => {
      const list = await request('/api/students', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(list.status, 200);
      assert.equal(list.data.students.length, 5);
      assert.equal(list.data.pagination.total, 5);

      const single = await request(`/api/students/${createdIds[0]}`, {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(single.status, 200);
      assert.equal(single.data.student.email, 'aarav@example.com');

      const notFound = await request('/api/students/99999', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(notFound.status, 404);

      const badId = await request('/api/students/abc', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(badId.status, 400);
    });

    it('filters by city and department (case-insensitive)', async () => {
      const byCity = await request('/api/students?city=delhi', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(byCity.status, 200);
      assert.equal(byCity.data.students.length, 2);
      assert.ok(byCity.data.students.every((s) => s.city === 'Delhi'));

      const byDept = await request('/api/students?department=computer%20science', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(byDept.status, 200);
      assert.equal(byDept.data.students.length, 2);
      assert.ok(byDept.data.students.every((s) => s.department === 'Computer Science'));
    });

    it('filters students whose marks are greater than a specified value', async () => {
      const res = await request('/api/students?minMarks=85', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.students.length, 2);
      assert.deepEqual(
        res.data.students.map((s) => s.name).sort(),
        ['Aarav Sharma', 'Sneha Nair']
      );

      const resAlias = await request('/api/students?marksGt=80', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(resAlias.status, 200);
      assert.equal(resAlias.data.students.length, 3);
    });

    it('filters students within a given age range', async () => {
      const res = await request('/api/students?minAge=20&maxAge=22', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.students.length, 3);
      assert.ok(res.data.students.every((s) => s.age >= 20 && s.age <= 22));

      const invalidRange = await request('/api/students?minAge=25&maxAge=20', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(invalidRange.status, 400);
    });

    it('sorts students by marks in ascending and descending order', async () => {
      const asc = await request('/api/students?sortBy=marks&order=asc', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(asc.status, 200);
      assert.deepEqual(
        asc.data.students.map((s) => s.marks),
        [68, 78, 85, 92, 95]
      );

      const desc = await request('/api/students?sortBy=marks&order=desc', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(desc.status, 200);
      assert.deepEqual(
        desc.data.students.map((s) => s.marks),
        [95, 92, 85, 78, 68]
      );

      const shortDesc = await request('/api/students?sort=-marks', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(shortDesc.status, 200);
      assert.deepEqual(
        shortDesc.data.students.map((s) => s.marks),
        [95, 92, 85, 78, 68]
      );
    });

    it('paginates students using page and limit query parameters', async () => {
      const page1 = await request('/api/students?sortBy=marks&order=desc&page=1&limit=2', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(page1.status, 200);
      assert.equal(page1.data.students.length, 2);
      assert.deepEqual(page1.data.students.map((s) => s.marks), [95, 92]);
      assert.deepEqual(page1.data.pagination, {
        total: 5,
        page: 1,
        limit: 2,
        totalPages: 3,
        hasNextPage: true,
        hasPrevPage: false
      });

      const page2 = await request('/api/students?sortBy=marks&order=desc&page=2&limit=2', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(page2.status, 200);
      assert.deepEqual(page2.data.students.map((s) => s.marks), [85, 78]);
      assert.equal(page2.data.pagination.hasNextPage, true);
      assert.equal(page2.data.pagination.hasPrevPage, true);

      const page3 = await request('/api/students?sortBy=marks&order=desc&page=3&limit=2', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(page3.status, 200);
      assert.deepEqual(page3.data.students.map((s) => s.marks), [68]);
      assert.equal(page3.data.pagination.hasNextPage, false);
      assert.equal(page3.data.pagination.hasPrevPage, true);

      const badPagination = await request('/api/students?page=0&limit=200', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(badPagination.status, 400);
    });

    it('allows admin to update a student and denies student role', async () => {
      const targetId = createdIds[1];

      const forbidden = await request(`/api/students/${targetId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: { marks: 99 }
      });
      assert.equal(forbidden.status, 403);

      const emptyUpdate = await request(`/api/students/${targetId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {}
      });
      assert.equal(emptyUpdate.status, 400);

      const updated = await request(`/api/students/${targetId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { marks: 88, city: 'Pune' }
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.student.marks, 88);
      assert.equal(updated.data.student.city, 'Pune');
      assert.equal(updated.data.student.name, 'Priya Verma');
    });

    it('allows admin to delete a student and denies student role', async () => {
      const targetId = createdIds[4];

      const forbidden = await request(`/api/students/${targetId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(forbidden.status, 403);

      const deleted = await request(`/api/students/${targetId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.equal(deleted.status, 200);
      assert.equal(deleted.data.student.id, targetId);

      const getDeleted = await request(`/api/students/${targetId}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.equal(getDeleted.status, 404);
    });

    it('handles malformed JSON and unknown routes cleanly', async () => {
      const malformed = await request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad json'
      });
      assert.equal(malformed.status, 400);

      const unknown = await request('/api/nonexistent');
      assert.equal(unknown.status, 404);
    });
  });
});
