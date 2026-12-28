const path = require("node:path");
const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");

const app = express();
const port = Number(process.env.PORT) || 3000;
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "localhost",
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "crud_task",
  waitForConnections: true,
  connectionLimit: 10,
});

app.use(express.json({ limit: "10kb" }));
app.use(express.static(__dirname));

function validateUserFields(body, includePassword) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "A JSON object is required.";
  }

  const { firstName, lastName, emailId, password } = body;
  if (
    typeof firstName !== "string" ||
    firstName.trim().length < 1 ||
    firstName.trim().length > 80 ||
    /[\u0000-\u001f<>]/.test(firstName)
  ) {
    return "First name must be 1–80 characters.";
  }
  if (
    typeof lastName !== "string" ||
    lastName.trim().length < 1 ||
    lastName.trim().length > 80 ||
    /[\u0000-\u001f<>]/.test(lastName)
  ) {
    return "Last name must be 1–80 characters.";
  }
  if (
    typeof emailId !== "string" ||
    emailId.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailId.trim())
  ) {
    return "Enter a valid email address.";
  }
  if (includePassword && typeof password !== "string") {
    return "Password is required.";
  }
  if (
    typeof password === "string" &&
    password.length > 0 &&
    (password.length < 8 || Buffer.byteLength(password, "utf8") > 72)
  ) {
    return "Password must be at least 8 characters and no more than 72 bytes.";
  }
  return null;
}

function parseUserId(value) {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function toPublicUser(row) {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    emailId: row.emailId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

app.post("/api/users", async (req, res) => {
  const validationError = validateUserFields(req.body, true);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const firstName = req.body.firstName.trim();
  const lastName = req.body.lastName.trim();
  const emailId = req.body.emailId.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const [result] = await pool.execute(
    "INSERT INTO users (firstName, lastName, emailId, password_hash) VALUES (?, ?, ?, ?)",
    [firstName, lastName, emailId, passwordHash],
  );
  const [rows] = await pool.execute(
    "SELECT id, firstName, lastName, emailId, createdAt, updatedAt FROM users WHERE id = ?",
    [result.insertId],
  );
  return res.status(201).json({
    message: "Account created successfully.",
    data: toPublicUser(rows[0]),
  });
});

app.get("/api/users", async (_req, res) => {
  const [rows] = await pool.execute(
    "SELECT id, firstName, lastName, emailId, createdAt, updatedAt FROM users ORDER BY id DESC",
  );
  return res.json({ data: rows.map(toPublicUser) });
});

app.get("/api/users/:id", async (req, res) => {
  const id = parseUserId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: "User ID must be a positive integer." });
  }
  const [rows] = await pool.execute(
    "SELECT id, firstName, lastName, emailId, createdAt, updatedAt FROM users WHERE id = ?",
    [id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: "User not found." });
  }
  return res.json({ data: toPublicUser(rows[0]) });
});

app.put("/api/users/:id", async (req, res) => {
  const id = parseUserId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: "User ID must be a positive integer." });
  }
  const validationError = validateUserFields(req.body, false);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const firstName = req.body.firstName.trim();
  const lastName = req.body.lastName.trim();
  const emailId = req.body.emailId.trim().toLowerCase();
  let result;
  if (typeof req.body.password === "string" && req.body.password.length > 0) {
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    [result] = await pool.execute(
      "UPDATE users SET firstName = ?, lastName = ?, emailId = ?, password_hash = ? WHERE id = ?",
      [firstName, lastName, emailId, passwordHash, id],
    );
  } else {
    [result] = await pool.execute(
      "UPDATE users SET firstName = ?, lastName = ?, emailId = ? WHERE id = ?",
      [firstName, lastName, emailId, id],
    );
  }
  if (result.affectedRows === 0) {
    const [existing] = await pool.execute("SELECT id FROM users WHERE id = ?", [id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }
  }
  const [rows] = await pool.execute(
    "SELECT id, firstName, lastName, emailId, createdAt, updatedAt FROM users WHERE id = ?",
    [id],
  );
  return res.json({ message: "Account updated successfully.", data: toPublicUser(rows[0]) });
});

app.delete("/api/users/:id", async (req, res) => {
  const id = parseUserId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: "User ID must be a positive integer." });
  }
  const [result] = await pool.execute("DELETE FROM users WHERE id = ?", [id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "User not found." });
  }
  return res.json({ message: "Account deleted successfully." });
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((err, _req, res, _next) => {
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ error: "An account with this email already exists." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body must contain valid JSON." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }
  console.error(err);
  return res.status(500).json({ error: "An unexpected server error occurred." });
});

async function start() {
  await pool.query("SELECT 1");
  app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Could not start the server. Check MySQL is running and the database is configured.", error);
  process.exitCode = 1;
});
