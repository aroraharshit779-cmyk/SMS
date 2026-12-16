# Student Management System (SMS) API

Backend REST API built with Node.js, Express, SQLite (`node:sqlite`), `bcrypt`, and `jsonwebtoken` (JWT) for managing student records with authentication, role-based access control, search/filtering, sorting, and pagination.

## Features

- **User Authentication**:
  - Register (`POST /api/auth/register`) and log in (`POST /api/auth/login`) with email and password.
  - Passwords hashed securely using `bcrypt`.
  - JWT issued on registration/login and verified via Bearer token middleware.
  - Current user profile endpoint (`GET /api/auth/me`).
- **Student Management**:
  - Create (`POST /api/students`), list (`GET /api/students`), view by ID (`GET /api/students/:id`), update (`PUT /api/students/:id` / `PATCH /api/students/:id`), and delete (`DELETE /api/students/:id`) student records.
  - Student fields: `name`, `email`, `age`, `marks`, `city`, `department`.
- **Search, Filtering & Sorting** (`GET /api/students`):
  - Filter by `city` or `department` (case-insensitive).
  - Filter students with marks greater than a value (`minMarks` or `marksGt`), plus optional `marksGte` and `maxMarks`/`marksLt`.
  - Filter by age range (`minAge`, `maxAge`).
  - General text search (`search`) across name, email, city, and department.
  - Sort by marks ascending or descending (`sortBy=marks&order=asc|desc`, `sort=asc|desc`, or `sort=marks|-marks`).
- **Pagination** (`GET /api/students`):
  - Paginate results using `page` (default `1`) and `limit` (default `10`, max `100`) query parameters.
- **Role-Based Authorization**:
  - `admin`: Can view, create, update, and delete student records.
  - `student`: Can view student records (`GET`), cannot modify them (`403 Forbidden` on `POST`/`PUT`/`PATCH`/`DELETE`).

## Setup & Running

```bash
npm install
cp .env.example .env
npm start
```

For development auto-reload:

```bash
npm run dev
```

Run the test suite:

```bash
npm test
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port |
| `JWT_SECRET` | `sms-dev-secret-change-in-production` | Secret key used to sign/verify JWTs |
| `JWT_EXPIRES_IN` | `1d` | Token expiration duration |
| `DB_PATH` | `./data/sms.db` | SQLite database file path |
| `BCRYPT_SALT_ROUNDS` | `10` | Salt rounds for `bcrypt` password hashing |

## API Endpoints

### Health

- `GET /api/health` — Returns `{ success: true, status: "ok" }`

### Authentication

- `POST /api/auth/register`
  - Body: `{ "name": "Alice", "email": "alice@example.com", "password": "password123", "role": "admin" }` (`name` is optional; `role` defaults to `"student"`, allowed: `"admin"` | `"student"`)
  - Response: `201 Created` with `user` and `token`
- `POST /api/auth/login`
  - Body: `{ "email": "alice@example.com", "password": "password123" }`
  - Response: `200 OK` with `token` and `user`
- `GET /api/auth/me` *(Protected)*
  - Header: `Authorization: Bearer <token>`
  - Response: `200 OK` with authenticated `user`

### Students *(All Protected — require `Authorization: Bearer <token>`)*

- `POST /api/students` *(Admin only)*
  - Body: `{ "name": "John Doe", "email": "john@example.com", "age": 20, "marks": 88.5, "city": "Delhi", "department": "Computer Science" }`
- `GET /api/students` *(Admin & Student)*
  - Query parameters:
    - `city` — Filter by city (e.g. `?city=Delhi`)
    - `department` — Filter by department (e.g. `?department=Computer Science`)
    - `minMarks` / `marksGt` — Students with `marks > value` (e.g. `?minMarks=80`)
    - `minAge` & `maxAge` — Students with `minAge <= age <= maxAge` (e.g. `?minAge=19&maxAge=22`)
    - `search` — Substring match across `name`, `email`, `city`, `department`
    - `sortBy=marks&order=asc|desc` (or `sort=asc|desc` / `sort=marks|-marks`)
    - `page` (default `1`) & `limit` (default `10`, max `100`)
- `GET /api/students/:id` *(Admin & Student)*
- `PUT /api/students/:id` / `PATCH /api/students/:id` *(Admin only)*
- `DELETE /api/students/:id` *(Admin only)*
