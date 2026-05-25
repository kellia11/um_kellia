const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'SmartHRMS',
});

app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword]
    );
    res.status(201).json({ message: 'User registered successfully', userId: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email already exists' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    res.json({ message: 'Login successful', userId: user.id, name: user.name });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ── Departments ──────────────────────────────────────────
app.get('/api/departments', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM departments');
  res.json(rows);
});

app.post('/api/departments', async (req, res) => {
  const { name, description } = req.body;
  try {
    const [result] = await db.query('INSERT INTO departments (name, description) VALUES (?, ?)', [name, description]);
    res.status(201).json({ id: result.insertId, name, description });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/departments/:id', async (req, res) => {
  const { name, description } = req.body;
  await db.query('UPDATE departments SET name=?, description=? WHERE id=?', [name, description, req.params.id]);
  res.json({ message: 'Updated' });
});

app.delete('/api/departments/:id', async (req, res) => {
  await db.query('DELETE FROM departments WHERE id=?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

// ── Job Roles ─────────────────────────────────────────────
app.get('/api/job-roles', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM job_roles');
  res.json(rows);
});

app.post('/api/job-roles', async (req, res) => {
  const { title, description } = req.body;
  try {
    const [result] = await db.query('INSERT INTO job_roles (title, description) VALUES (?, ?)', [title, description]);
    res.status(201).json({ id: result.insertId, title, description });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/job-roles/:id', async (req, res) => {
  const { title, description } = req.body;
  await db.query('UPDATE job_roles SET title=?, description=? WHERE id=?', [title, description, req.params.id]);
  res.json({ message: 'Updated' });
});

app.delete('/api/job-roles/:id', async (req, res) => {
  await db.query('DELETE FROM job_roles WHERE id=?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

// ── Employees ─────────────────────────────────────────────
app.get('/api/employees', async (req, res) => {
  const [rows] = await db.query(`
    SELECT e.*, d.name AS department_name, j.title AS job_role_name
    FROM employees e
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN job_roles j ON e.job_role_id = j.id
  `);
  res.json(rows);
});

app.post('/api/employees', async (req, res) => {
  const { name, email, phone, department_id, job_role_id } = req.body;
  try {
    const [result] = await db.query(
      'INSERT INTO employees (name, email, phone, department_id, job_role_id) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone, department_id || null, job_role_id || null]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Email already exists' });
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/employees/:id', async (req, res) => {
  const { name, email, phone, department_id, job_role_id } = req.body;
  await db.query(
    'UPDATE employees SET name=?, email=?, phone=?, department_id=?, job_role_id=? WHERE id=?',
    [name, email, phone, department_id || null, job_role_id || null, req.params.id]
  );
  res.json({ message: 'Updated' });
});

app.delete('/api/employees/:id', async (req, res) => {
  await db.query('DELETE FROM employees WHERE id=?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

async function initDB() {
  try {
    // Check existing columns in users table
    const [columns] = await db.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = 'SmartHRMS' AND TABLE_NAME = 'users'
    `);
    const colNames = columns.map(c => c.COLUMN_NAME);

    // If table exists but missing required columns, drop and recreate
    if (colNames.length > 0 && (!colNames.includes('id') || !colNames.includes('name') || !colNames.includes('email') || !colNames.includes('password'))) {
      await db.query('DROP TABLE IF EXISTS users');
      console.log('Dropped malformed users table');
    }

    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL DEFAULT '',
        email VARCHAR(100) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL
      )
    `);
    console.log('Users table ready');

    await db.query(`
      CREATE TABLE IF NOT EXISTS departments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        description TEXT
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS job_roles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(100) NOT NULL,
        description TEXT
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL UNIQUE,
        phone VARCHAR(20),
        department_id INT,
        job_role_id INT,
        FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
        FOREIGN KEY (job_role_id) REFERENCES job_roles(id) ON DELETE SET NULL
      )
    `);

    console.log('Database initialized successfully');
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (err) {
    console.error('Database initialization failed:', err.message);
    process.exit(1);
  }
}

initDB();
