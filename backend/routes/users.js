const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const db = require('../config/db');
const loginLimit = require('../middleware/login-limit');
const JWT_SECRET = process.env.JWT_SECRET;
// Compared against when the username is unknown, so response time doesn't reveal it.
const unknownUserHash = bcrypt.hashSync('unknown-user', 10);

router.post('/register', async (req, res) => {
    try {
        const {username, email, password} = req.body || {};
        if (typeof username !== 'string' || !username.trim() || username.length > 255 ||
            typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 ||
            typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
            return res.status(400).json({ message: 'Provide a username, valid email, and password (up to 72 bytes)' });
        }

        const alrUser = await db.query('select * from users where username=$1 or email=$2', [username, email]);
        if (alrUser.rows.length > 0) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        const newUser = await db.query('insert into users (username, email, password_hash) values ($1, $2, $3) returning id, username', [username, email, password_hash]);

        const token = jwt.sign({ id: newUser.rows[0].id }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: newUser.rows[0] });
    } catch (err) {
        if (err.code === "23505") return res.status(409).json({ message: "Username or email already exists" });
        console.error("Error registering user:", err);
        res.status(500).json({ message: 'Internal server error' });
    }
});

router.post('/login', loginLimit(), async (req, res) => {
    try {
        const {username, password} = req.body || {};
        if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
            return res.status(400).json({ message: 'Username and password are required' });
        }
        const user = await db.query('select * from users where username=$1', [username]);
        const isMatch = await bcrypt.compare(password, user.rows[0]?.password_hash || unknownUserHash);
        if (!user.rows.length || !isMatch) {
            return res.status(400).json({ message: 'Incorrect username or password' });
        }
        const token = jwt.sign({ id: user.rows[0].id }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: { id: user.rows[0].id, username: user.rows[0].username } });
    } catch (err) {
        console.error("Error logging in user:", err);
        res.status(500).json({ message: 'Internal server error' });
    }
});

router.get('/me', require('../middleware/auth'), async (req, res) => {
    try {
        const result = await db.query('SELECT id, username FROM users WHERE id=$1', [req.user.id]);
        if (!result.rows.length) return res.status(401).json({ message: 'Account not found' });
        res.json(result.rows[0]);
    } catch { res.status(500).json({ message: 'Unable to load account' }); }
});

module.exports = router;