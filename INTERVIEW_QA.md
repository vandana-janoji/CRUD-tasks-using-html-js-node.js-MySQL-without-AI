# Full-Stack CRUD Interview Questions and Answers

Questions below refer to the implementation in People Desk. The architecture and setup are in [README.md](./README.md); database details are in [DATABASE_GUIDE.md](./DATABASE_GUIDE.md).

## Architecture and data flow

### 1. What does CRUD mean, and how is it implemented here?

CRUD means Create, Read, Update, and Delete. This app maps them to `POST /api/users`, `GET /api/users` or `GET /api/users/:id`, `PUT /api/users/:id`, and `DELETE /api/users/:id`. The browser makes requests from one page; Express performs validation and database work; MySQL persists the records.

### 2. What are the frontend, backend, and database responsibilities?

The frontend (`index.html`, `styles.css`, `script.js`) gathers input, provides early validation, calls the API, renders records, and shows messages. The backend (`server.js`) parses requests, validates again, hashes passwords, runs parameterized SQL, and returns JSON. MySQL enforces durable storage, unique email, and required fields.

### 3. How does a user registration travel through the system?

The form submit handler reads its named inputs, prevents page navigation, trims appropriate fields, serializes the object as JSON, and sends a same-origin `fetch()` request. Express's JSON middleware parses it into `req.body`; the route validates it, hashes the password, inserts it with a parameterized query, selects the public row, and responds with JSON and `201`. The browser parses that response and refreshes the directory.

### 4. Where is the application running, and which protocols and ports are involved?

`node server.js` runs the Node/Express HTTP server. Its default origin is `http://localhost:3000`; `PORT` can change this. MySQL is a separate service, normally at `localhost:3306`, and the Node process connects using MySQL's protocol. HTTP is for local development; a public deployment should serve HTTPS.

### 5. Why does opening `index.html` directly not work?

Opening it as a `file://` document does not start Node.js and does not provide the app's `/api/users` endpoints. Run the server and visit `http://localhost:3000`; Express serves the HTML, CSS, JavaScript, and API from one origin.

## Validation and API behavior

### 6. Why validate in both browser and server?

Browser validation gives fast, friendly feedback, but a client can be modified or bypassed. Server validation is authoritative because all clients must pass through it. The backend checks request shape, types, lengths, email structure, and password length before database work.

### 7. What does `express.json()` do?

It is Express middleware that parses incoming JSON request bodies and makes the parsed object available at `req.body`. Invalid JSON is rejected by the error middleware with a JSON `400` response. The app sets a `10kb` body limit and returns `413` for an oversized body.

### 8. Why use `fetch()` and JSON instead of navigating to another form page?

`fetch()` lets the browser call the API asynchronously, handle its response, and update the current DOM. `event.preventDefault()` stops the browser's default form submission/navigation. This keeps create, read, update, and delete interactions on `index.html`.

### 9. How are HTTP methods used?

`POST` creates a record, `GET` reads records, `PUT` replaces the editable fields of one record, and `DELETE` removes one record. IDs appear in the URL for individual account operations. These conventions make endpoint purpose clear.

### 10. How does the app handle API errors?

The backend returns appropriate HTTP status codes and a JSON `{ "error": "..." }` object. `requestJson()` catches network failures, invalid JSON, and non-2xx statuses and turns them into errors the UI can display. The error middleware maps duplicate email to `409`, bad JSON/input to `400`, missing records to `404`, too-large JSON to `413`, and unexpected errors to `500`.

### 11. What happens when the user edits an account but leaves password blank?

The frontend removes the empty password property from the update payload. The backend also has an update branch that changes only first name, last name, and email when no non-empty password is sent. The existing bcrypt hash remains unchanged.

### 12. How are duplicate emails prevented?

The `users` table has a unique index on `emailId`; the backend also normalizes the email to lowercase. The database constraint is authoritative, including when concurrent requests race. The MySQL duplicate-key error becomes HTTP `409 Conflict`.

## JavaScript and backend implementation

### 13. How are conditions used in the code?

The frontend checks `form.reportValidity()`, email shape, and password byte length before sending. `editingId !== null` decides between `POST` and `PUT`. A blank edit password is omitted, and `window.confirm()` decides whether to send a delete request. Backend `if` checks validate fields and IDs, choose password/no-password SQL, and return `400` or `404` when appropriate.

### 14. How are loops used?

`renderUsers()` uses `for...of` to create one row per account in the fetched array. The backend uses `rows.map(toPublicUser)` to convert the list of MySQL rows into public response objects. These loops process each record without exposing `password_hash`.

### 15. What is asynchronous about the API implementation?

Network calls, bcrypt hashing, and MySQL operations take time. The frontend uses `async`/`await` around `fetch`; Express route handlers await hashing and pool queries. Waiting this way avoids blocking the event loop while operations are pending. Express 5 forwards rejected async route promises to error middleware.

### 16. Why use parameterized SQL?

The app passes query text and values separately using `pool.execute(sql, values)`. MySQL treats each bound value as data, not executable SQL syntax, which protects against SQL injection for those values and handles quoting correctly. Never build a query by concatenating user input.

### 17. Why hash passwords with bcrypt?

Passwords should not be stored in plaintext or reversibly encrypted. bcrypt stores a salted, computationally expensive hash; the app hashes before insertion and never selects or returns that hash in its public API. The configured work factor is `12`.

### 18. Why use a connection pool?

A pool reuses a bounded set of database connections across requests, rather than opening and closing a new connection for every query. This is more efficient under repeated API traffic. The pool is configured in `server.js` with a connection limit.

## Database, project configuration, and quality

### 19. What do the primary key and unique index do?

`id` is an auto-increment primary key: it uniquely identifies a row and is used by item API paths. The unique index on `emailId` prevents duplicate accounts and accelerates email lookups. `NOT NULL` columns prevent incomplete records at the schema level.

### 20. What is the purpose of `package.json`?

It defines project metadata, runtime dependencies, and commands such as `npm start` and `npm test`. `npm install` uses it and `package-lock.json` to install dependencies. In this app the dependencies include Express, `mysql2`, and `bcryptjs`.

### 21. What does `npm test` verify here?

The current script runs `node --check` on the server and browser JavaScript files. That catches JavaScript syntax errors; it does not replace integration tests or verify a live MySQL deployment. A separate live CRUD smoke test was used during implementation.

### 22. Is this application ready to expose publicly?

Not as-is. The sample has no user authentication or authorization, so anyone who can reach the API could list, edit, or delete accounts. A production deployment must add access control, HTTPS, secure secret management, appropriate database permissions, rate limits, and other operational protections.
