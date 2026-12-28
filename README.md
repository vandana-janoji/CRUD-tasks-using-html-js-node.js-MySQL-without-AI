# People Desk: Full-Stack CRUD Application

People Desk is a single-page account directory built with HTML, CSS, browser JavaScript, Node.js/Express and MySQL. The user can register an account, view the directory, edit an account, and delete an account without leaving `index.html`.

The browser sends and receives JSON over HTTP. Express serves both the page and its APIs from the same origin. MySQL stores account records; passwords are hashed with bcrypt before they reach the database and are never returned by the API.

## What the application does

- **Create:** register a person with `firstName`, `lastName`, `emailId`, and `password`.
- **Read:** fetch the account directory or one account by its numeric ID.
- **Update:** change first name, last name, and email; a new password is optional.
- **Delete:** delete an account after the user confirms the action.
- **Validate:** check the form in the browser and re-check every submitted value on the server.
- **Handle responses:** show success, validation, duplicate-email, not-found, server, and network errors in the page.

## Requirements

- Node.js 18 or newer, with npm.
- MySQL 8 or a compatible MySQL server.

## Setup and start

1. Open a terminal in the project directory.
2. Install the dependencies:

   ```sh
   npm install
   ```

3. Create the database and table by running [database.sql](./database.sql) with a MySQL client:

   ```sh
   mysql -u root -p < database.sql
   ```

   The script creates the `crud_task` database and `users` table if they do not already exist. Read [DATABASE_GUIDE.md](./DATABASE_GUIDE.md) for the schema and every SQL operation used by the app.

4. Configure the MySQL connection if the defaults do not match your local server. Defaults are host `localhost`, port `3306`, user `root`, empty password, and database `crud_task`.

   Environment variables:

   | Variable | Default | Meaning |
   | --- | --- | --- |
   | `MYSQL_HOST` | `localhost` | MySQL server host |
   | `MYSQL_PORT` | `3306` | MySQL server port |
   | `MYSQL_USER` | `root` | MySQL user |
   | `MYSQL_PASSWORD` | empty | MySQL password |
   | `MYSQL_DATABASE` | `crud_task` | Database name |
   | `PORT` | `3000` | HTTP port for the Node.js app |

   Example in PowerShell:

   ```powershell
   $env:MYSQL_USER = "your_mysql_user"
   $env:MYSQL_PASSWORD = "your_mysql_password"
   node server.js
   ```

5. Start the server from the project directory:

   ```sh
   node server.js
   ```

   Or use the package script:

   ```sh
   npm start
   ```

   The server checks that MySQL is reachable before it begins listening. If the database cannot be reached, it reports a startup error in the terminal.

6. Visit **http://localhost:3000** in a browser. Do not double-click `index.html`: the page needs the Node.js server so its relative `/api/users` requests can reach the backend.

### Where and how it runs

- **Frontend:** `index.html`, `styles.css`, and `script.js` are served by Express. The browser renders the page and temporarily holds form values and the fetched directory in JavaScript/DOM memory. The app does not persist accounts in browser storage.
- **Backend:** `node server.js` starts the Express server. The default HTTP origin is `http://localhost:3000`; set `PORT` to use another port.
- **Database:** MySQL listens on `localhost:3306` by default, independently of the web server's port. Node connects to it through a `mysql2` connection pool.
- **Protocol:** the development app uses HTTP. `http://localhost:3000` is the browser-to-Node connection; Node then uses the MySQL protocol to communicate with MySQL. For a public deployment, put the app behind HTTPS and configure production database credentials securely.
- **Navigation:** the UI uses same-origin `fetch()` requests and updates its page in place. It does not navigate to a separate create, update, or delete page.

## How data travels through the application

1. **Capture in the frontend:** the registration form in `index.html` has named controls for `firstName`, `lastName`, `emailId`, and `password`. The submit handler in `script.js` reads them from `form.elements`.
2. **Frontend checks and parsing:** the submit handler prevents a normal form navigation, calls the browser's `reportValidity()` for required/email/minimum-length constraints, trims names and email, checks the email shape and the password byte limit, and creates a JavaScript object. `JSON.stringify()` serializes the object into the request body.
3. **HTTP request:** `fetch()` calls `/api/users` with `Content-Type: application/json`. For edits it uses `PUT /api/users/:id`; for reads and deletes it calls the corresponding endpoint. Because the frontend and API are on the same origin, no CORS setup is needed.
4. **Backend parsing and validation:** `express.json()` parses a JSON request body into `req.body`. `validateUserFields()` independently checks the body shape, field types, name lengths, email format, and password limits. The backend trims names and lowercases email before storage. Browser validation improves usability; server validation is the trusted enforcement because clients can bypass browser checks.
5. **Database operation:** the route calls `pool.execute()` with SQL placeholders and a separate array of values. This parameterization protects SQL structure from being interpreted as user-provided SQL. Passwords are hashed using bcrypt before `INSERT` or a password-changing `UPDATE`.
6. **Response and render:** the backend returns JSON and an HTTP status. `requestJson()` parses the response and throws an error when the network fails, JSON cannot be read, or the status is not successful. On success, `script.js` refreshes the directory and renders user fields as text nodes rather than inserting user data as HTML.

### Important code snippets

These four snippets illustrate the main data path. See the source files for their full context.

#### 1. Capture input and stop native navigation (`script.js`)

```js
function getFormValues() {
  return {
    firstName: form.elements.firstName.value.trim(),
    lastName: form.elements.lastName.value.trim(),
    emailId: form.elements.emailId.value.trim(),
    password: form.elements.password.value,
  };
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const values = getFormValues();
  // Validate and send values to the API.
});
```

`preventDefault()` keeps the interaction on the same page. Trimming names and email avoids accidental leading/trailing spaces; the password is not trimmed or logged.

#### 2. Validate and call the API (`script.js`)

```js
const values = getFormValues();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.emailId)) {
  showFormError("Enter a valid email address.");
  return;
}

const response = await fetch("/api/users", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(values),
});
```

The actual app sends the response through `requestJson()`, which parses JSON and checks `response.ok`, and then reports errors or refreshes the directory.

#### 3. Re-validate, hash, and insert on the server (`server.js`)

```js
const validationError = validateUserFields(req.body, true);
if (validationError) {
  return res.status(400).json({ error: validationError });
}

const passwordHash = await bcrypt.hash(req.body.password, 12);
const [result] = await pool.execute(
  "INSERT INTO users (firstName, lastName, emailId, password_hash) VALUES (?, ?, ?, ?)",
  [req.body.firstName.trim(), req.body.lastName.trim(),
    req.body.emailId.trim().toLowerCase(), passwordHash],
);
```

The server does not trust client-side checks. `?` placeholders represent data values, not SQL syntax. The real route then selects the newly created public account fields and returns status `201`.

#### 4. Branch for create/update and loop over fetched users (`script.js`)

```js
const wasEditing = editingId !== null;
const body = { ...values };
if (wasEditing && body.password.length === 0) delete body.password;

const payload = await requestJson(
  wasEditing ? `/api/users/${editingId}` : "/api/users",
  {
    method: wasEditing ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  },
);
```

The `if` condition omits a blank optional edit password, preserving the existing hash. In `renderUsers()`, a `for...of` loop creates one table row and its action buttons for every returned user. The server similarly uses `rows.map(toPublicUser)` to shape the directory response.

## Conditions, loops, and error handling

- **Frontend conditions:** `reportValidity()` stops submission when native form rules fail. An email regular-expression check and password byte-length check show an inline error and stop the handler. `editingId !== null` selects create (`POST`) versus update (`PUT`); an empty password during update is omitted. Delete is sent only if `window.confirm()` returns true.
- **Frontend loop:** `renderUsers(users)` clears the existing table, updates the count/empty state, then loops through each user to build a row. It uses `textContent` for server-provided names and email addresses.
- **Backend conditions:** `validateUserFields()` returns a message when a field fails a condition; routes return `400` for invalid input. `parseUserId()` accepts only a positive safe integer. The update route has a password-present branch and a no-password branch. Missing rows return `404`.
- **Database/API errors:** the unique email constraint can trigger MySQL `ER_DUP_ENTRY`, mapped to `409`. Invalid JSON returns `400`, oversized request bodies return `413`, and other server/database failures are logged on the server and return a generic `500` JSON error.
- **Async operations:** API handlers await MySQL and bcrypt work. Express 5 forwards rejected route promises to the error middleware. The frontend disables the form submit button while a mutation is in progress and restores it in `finally`.

## API reference

All API routes are on the same HTTP origin and return JSON. User fields are `firstName`, `lastName`, `emailId`, and `password` (only needed to create or change a password).

| Method | Path | Purpose | Typical success |
| --- | --- | --- | --- |
| `POST` | `/api/users` | Create/register an account | `201 Created` |
| `GET` | `/api/users` | Retrieve all accounts, newest first | `200 OK` |
| `GET` | `/api/users/:id` | Retrieve one account | `200 OK` |
| `PUT` | `/api/users/:id` | Update name/email and optionally password | `200 OK` |
| `DELETE` | `/api/users/:id` | Delete an account | `200 OK` |

Successful mutation responses include a `message`; account data is returned in `data`. Errors have the form `{ "error": "..." }`. Invalid values/IDs return `400`, duplicate email returns `409`, missing account returns `404`, oversized JSON returns `413`, and unexpected errors return `500`. Password hashes are excluded from all read and mutation responses.

An update request may omit `password` or send an empty string to keep the current password. A non-empty password replaces it with a new hash.

## Why `package.json` matters

`package.json` is the Node project manifest. It identifies the application and declares the packages that `server.js` requires: Express for HTTP/static serving, `mysql2` for MySQL, and `bcryptjs` for password hashing. `npm install` uses these dependency declarations (and `package-lock.json`) to install repeatable dependency versions.

It also defines convenient commands:

- `npm start` runs `node server.js`.
- `npm test` performs JavaScript syntax checks on `server.js` and `script.js`; it is not a full automated behavior-test suite.

`package-lock.json` records the resolved dependency tree for consistent installs across machines. Do not put database passwords in `package.json`; supply them using environment variables.

## Project files

- [index.html](./index.html) — registration form and account directory.
- [styles.css](./styles.css) — responsive UI styling.
- [script.js](./script.js) — input collection, browser validation, API calls, rendering, and UI feedback.
- [server.js](./server.js) — Express server, API routes, server validation, and MySQL calls.
- [database.sql](./database.sql) — creates the database and table.
- [DATABASE_GUIDE.md](./DATABASE_GUIDE.md) — schema, SQL statements, constraints, and database lifecycle.
- [INTERVIEW_QA.md](./INTERVIEW_QA.md) — interview questions and answers about this application.
- [dispaly.html](./dispaly.html) — standalone JavaScript practice page; it is not part of the account flow.
