const router = require("express").Router();
const db = require("../config/db");
const auth = require("../middleware/auth");

// create a new note
router.post("/", auth, async (req, res) => {
  try {
    const user_id = req.user.id;
    const newNote = await db.query(
      "insert into notes (user_id, title, content) values ($1, $2, $3) returning *",
      [user_id, "Untitled Note", {}],
    );
    res.status(201).json(newNote.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// get all notes for a user
router.get("/", auth, async (req, res) => {
  try {
    const user_id = req.user.id;
    // console.log(req.user);
    const result = await db.query(
      "select * from notes where user_id=$1 order by updated_at desc",
      [user_id],
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

// get a single note by id
router.get("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;
    const result = await db.query(
      "select * from notes where notes_id=$1 and user_id=$2",
      [id, user_id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Note not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

// update a note
router.put("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;
    const user_id = req.user.id;
    const result = await db.query(
      "update notes set title=coalesce($1, title), content=coalesce($2, content), updated_at=current_timestamp where notes_id=$3 and user_id=$4 returning *",
      [title || null, content || null, id, user_id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Note not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

// delete a note
router.delete("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;
    const result = await db.query(
      "delete from notes where notes_id=$1 and user_id=$2 returning *",
      [id, user_id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Note not found" });
    }
    res.json({ message: "Note deleted successfully" });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
