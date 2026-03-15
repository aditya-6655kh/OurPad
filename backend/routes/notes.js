const router = require('express').Router();
const db = require('../config/db');

// create a new note
router.post('/', async (req, res) => {
    try{
        const {user_id, title, content} = req.body;
        const newNote = await db.query(
            'insert into notes (user_id, title, content) values ($1, $2, $3) returning *',
            [user_id, title || 'Untitled Note', content || {}]
        );
        res.status(201).json(newNote.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// get all notes for a user
router.get('/', async (req, res) => {
    try {
        const result = await db.query('select * from notes order by updated_at desc');
        res.json(result.rows);
    }catch(err){
        console.error(err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// get a single note by id
router.get('/:id', async (req, res) => {
    try {
        const {id} = req.params;
        const result = await db.query('select * from notes where notes_id=$1', [id]);
        if(result.rows.length === 0){
            return res.status(404).json({ error: 'Note not found' });
        }
        res.json(result.rows[0]);
    }catch(err){
        console.error(err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// update a note 
router.put('/:id', async (req, res) => {
    try {
        const {id} = req.params;
        const {title, content} = req.body;
        const result = await db.query(
            'update notes set title=$1, content=$2, updated_at=current_timestamp where notes_id=$3 returning *',
            [title, content, id]
        );

        if(result.rows.length === 0){
            return res.status(404).json({ error: 'Note not found' });
        }
        res.json(result.rows[0]);
    }catch(err){
        console.error(err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;