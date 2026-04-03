const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const db = require('../config/db');
const JWT_SECRET = process.env.JWT_SECRET;

router.post('/register', async (req, res) => {
    try {
        const {username, email, password} = req.body;

        const alrUser = await db.query('select * from users where username=$1 and email=$2', [username, email]);
        if (alrUser.rows.length > 0) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        const newUser = await db.query('insert into users (username, email, password_hash) values ($1, $2, $3) returning id, username', [username, email, password_hash]);

        const token = jwt.sign({ id: newUser.rows[0].id }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: newUser.rows[0] });
    } catch (err) {
        console.error("Error registering user:", err);
        res.status(500).json({ message: 'Internal server error' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const {username, password} = req.body;
        const user = await db.query('select * from users where username=$1', [username]);
        if (user.rows.length === 0) {
            return res.status(400).json({ message: 'User not found' });
        }
        const isMatch = await bcrypt.compare(password, user.rows[0].password_hash);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid password' });
        }
        const token = jwt.sign({ id: user.rows[0].id }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: user.rows[0] });
    } catch (err) {
        console.error("Error logging in user:", err);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;