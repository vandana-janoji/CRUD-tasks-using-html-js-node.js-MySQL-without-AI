# People Desk — HTML, JavaScript, Node.js and MySQL CRUD

A single-page account directory for registering, listing, editing and deleting users. The browser stays on `index.html`; Express serves the UI and its JSON API from the same origin. Passwords are hashed before they are stored and are never included in API responses.

## Features

- Register an account with first name, last name, email and password.
- Retrieve the account directory or an individual account.
- Edit names and email, and optionally replace the password.
- Delete an account after confirmation.
- Validate inputs in the browser and again on the server.
- Keep account data in MySQL; only transient form state lives in the browser.
- Return consistent JSON errors and handle network/API failures in the UI.

## Requirements

- Node.js 18 or newer and npm.
- MySQL 8 or a compatible MySQL server.

## Setup

1. **Install project dependencies** from the project directory:

   ```sh
   npm install
   ```

2. **Create the database and table.** Run the included `database.sql` using a MySQL client, for example:

   ```sh
   mysql -u root -p < database.sql
   ```

   The SQL creates the `crud_task` database and its `users` table. The email column is unique; passwords are stored in the `password_hash` column.

3. **Configure database access.** By default the app connects to MySQL at `localhost:3306` using user `root`, an empty password, and database `crud_task`. Set environment variables before starting if your setup differs:

   - `MYSQL_HOST`
   - `MYSQL_PORT`
   - `MYSQL_USER`
   - `MYSQL_PASSWORD`
   - `MYSQL_DATABASE`
   - `PORT` (defaults to `3000`)

   On PowerShell, for example:

   ```powershell
   $env:MYSQL_USER = "your_mysql_user"
   $env:MYSQL_PASSWORD = "your_mysql_password"
   node server.js
   ```

4. **Start the app:**

   ```sh
   node server.js
   ```

   Or use `npm start`. The server checks its MySQL connection during startup and prints a clear startup error if it cannot connect.

5. **Open the application** at [http://localhost:3000](http://localhost:3000). Use this URL rather than opening `index.html` directly so that browser requests can reach the API.

## API

All endpoints return JSON. User fields are `firstName`, `lastName`, `emailId` and (only when creating or changing it) `password`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/users` | Validate and register an account; responds with `201`. |
| `GET` | `/api/users` | Retrieve all accounts, newest first. |
| `GET` | `/api/users/:id` | Retrieve one account. |
| `PUT` | `/api/users/:id` | Update the account. Omit `password` or send an empty value to keep the current password. |
| `DELETE` | `/api/users/:id` | Delete the account. |

Successful responses contain `data` and, for mutations, a `message`. Errors use an appropriate HTTP status and an `{ "error": "..." }` body. Duplicate email addresses return `409`; invalid input returns `400`; missing IDs return `404`. Password hashes are excluded from all API results.

Example registration request:

```json
{
  "firstName": "Jamie",
  "lastName": "Rivera",
  "emailId": "jamie@example.com",
  "password": "choose-a-long-password"
}
```

## Validation and data flow

1. The form collects the four registration fields in `index.html`.
2. `script.js` trims names/email, performs browser-side checks and sends JSON with `fetch` to the same-origin API. It displays server and network errors without navigating away.
3. `server.js` parses JSON, checks types, lengths, email shape and password length, normalizes email casing, hashes passwords with bcrypt, and uses parameterized SQL statements.
4. MySQL stores the account. Read queries select only public columns; the password hash is never sent back.
5. The UI safely renders returned values as text, refreshes the directory after mutations and displays API status messages.

## Project files

- `index.html` — single-page registration form and account directory.
- `styles.css` — responsive visual styling.
- `script.js` — browser-side validation, API calls and rendering.
- `server.js` — Express static server, validation and CRUD API.
- `database.sql` — database and table definition.
- `dispaly.html` — original standalone JavaScript practice page; it is not part of the account flow.
