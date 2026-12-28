# People Desk Database Guide

This document focuses on the MySQL schema, how to initialize it, and how the application reads and writes data. The main project walkthrough is in [README.md](./README.md).

## Database connection

The Node backend uses `mysql2/promise` and a connection pool defined in `server.js`. A pool reuses connections across API requests rather than opening a new MySQL connection for every query.

Default connection settings:

| Setting | Default |
| --- | --- |
| Host | `localhost` |
| Port | `3306` |
| User | `root` |
| Password | empty |
| Database | `crud_task` |

Override these with `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE`. The app's HTTP port (`PORT`, default `3000`) is separate from MySQL's port.

The server runs `SELECT 1` before listening. This verifies database connectivity, but does not create missing tables. Initialize the schema once using the supplied SQL.

```sql
SELECT 1;
```

## Create the database and table

Run this from a terminal with MySQL client access:

```sh
mysql -u root -p < database.sql
```

The script is idempotent for these objects because it uses `CREATE DATABASE IF NOT EXISTS` and `CREATE TABLE IF NOT EXISTS`.

Equivalent SQL:

```sql
CREATE DATABASE IF NOT EXISTS crud_task
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE crud_task;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  firstName VARCHAR(80) NOT NULL,
  lastName VARCHAR(80) NOT NULL,
  emailId VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_emailId_unique (emailId)
);
```

## Schema explained

| Column | Type / rule | Purpose |
| --- | --- | --- |
| `id` | `INT UNSIGNED`, auto-increment, primary key | Stable numeric identifier for each account and API path parameter. |
| `firstName` | `VARCHAR(80) NOT NULL` | Required first name, limited by both application validation and schema length. |
| `lastName` | `VARCHAR(80) NOT NULL` | Required last name, limited by both application validation and schema length. |
| `emailId` | `VARCHAR(254) NOT NULL`, unique index | Required normalized email address. The unique index is the final defense against duplicate email records. |
| `password_hash` | `VARCHAR(255) NOT NULL` | bcrypt output; the original password is not stored. |
| `createdAt` | `TIMESTAMP`, default current time | Database-generated creation time. |
| `updatedAt` | `TIMESTAMP`, auto-updated | Database-generated time of the latest row update. |

`utf8mb4` supports the full range of Unicode text. The unique email index also supports lookups and enforces uniqueness even if two requests arrive at nearly the same time. The backend lowercases email before inserting/updating; the database's configured collation can also affect case comparison.

## Data operation flow

1. Express parses JSON into `req.body`.
2. The API validates the data and normalizes name/email fields.
3. Password input is hashed in the backend with bcrypt; only the hash enters SQL.
4. `pool.execute(sql, values)` sends the SQL and values separately.
5. MySQL enforces `NOT NULL`, primary key, column lengths, and the unique email constraint.
6. Read queries return only public columns; `password_hash` is never selected for API output.

The database contains durable account records. The browser does not act as a second database: it keeps only the current form values and the fetched directory in page memory.

## Queries used by the API

### Create: `POST /api/users`

The backend hashes the password and inserts the account:

```sql
INSERT INTO users (firstName, lastName, emailId, password_hash)
VALUES (?, ?, ?, ?);
```

The four `?` placeholders are bound to values by `mysql2`; do not concatenate user input into the SQL string. The backend then selects the newly inserted public row by `result.insertId`:

```sql
SELECT id, firstName, lastName, emailId, createdAt, updatedAt
FROM users
WHERE id = ?;
```

The password itself is never part of the SQL values; the final placeholder receives the bcrypt hash. An email collision violates `users_emailId_unique`; the API maps MySQL's `ER_DUP_ENTRY` to HTTP `409 Conflict`.

### Read all: `GET /api/users`

```sql
SELECT id, firstName, lastName, emailId, createdAt, updatedAt
FROM users
ORDER BY id DESC;
```

`ORDER BY id DESC` puts newer auto-incremented records first. The route maps each row through `toPublicUser()` before returning it.

### Read one: `GET /api/users/:id`

```sql
SELECT id, firstName, lastName, emailId, createdAt, updatedAt
FROM users
WHERE id = ?;
```

The API validates that `:id` is a positive safe integer before querying. Zero returned rows produce `404 Not Found`; an invalid ID produces `400 Bad Request`.

### Update details: `PUT /api/users/:id`

When password is missing or empty, only profile fields change:

```sql
UPDATE users
SET firstName = ?, lastName = ?, emailId = ?
WHERE id = ?;
```

When a new password is provided, the backend validates and hashes it, then also changes the hash:

```sql
UPDATE users
SET firstName = ?, lastName = ?, emailId = ?, password_hash = ?
WHERE id = ?;
```

The backend checks affected rows and looks up the ID when MySQL reports no changed values; this distinguishes an unchanged existing record from an ID that does not exist. Reusing an email already assigned to a different record triggers the unique index and returns `409`.

The existence check is:

```sql
SELECT id
FROM users
WHERE id = ?;
```

After confirming the record exists, the route reads its public fields for the response:

```sql
SELECT id, firstName, lastName, emailId, createdAt, updatedAt
FROM users
WHERE id = ?;
```

### Delete: `DELETE /api/users/:id`

```sql
DELETE FROM users
WHERE id = ?;
```

If `affectedRows` is zero, the API responds `404`; otherwise it returns a success message. The UI asks for confirmation before making the request.

## Inspecting data while developing

Useful read-only checks in a MySQL client:

```sql
USE crud_task;
SHOW TABLES;
DESCRIBE users;

SELECT id, firstName, lastName, emailId, createdAt, updatedAt
FROM users
ORDER BY id DESC;
```

Do not select `password_hash` when inspecting ordinary account data, and never expose it to the frontend. To test deletion or updates, use the app's UI/API; avoid manually changing live records unless you intend to.

## Query safety and production notes

- All app queries use `pool.execute()` with bound values. Keep that pattern for any new endpoint.
- Table and column names are fixed in the SQL; placeholders are for values, not identifiers.
- Database constraints protect integrity even if a future route misses a validation check.
- bcrypt hashing is performed in the backend, never in the browser or SQL.
- This learning app has no user login/session authorization; its CRUD endpoints are not suitable as-is for a public multi-user deployment. Add authentication, authorization, HTTPS, least-privilege DB credentials, and deployment secrets before exposing it publicly.
