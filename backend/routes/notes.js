const express = require('express');
const pool = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/:groupId', auth, async (req, res) => {
  try {
    const member = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [req.params.groupId, req.user.id]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'No eres miembro' });

    const result = await pool.query(
      `SELECT n.*, u.username, u.avatar_color
       FROM notes n
       INNER JOIN users u ON n.user_id = u.id
       WHERE n.group_id = $1
       ORDER BY n.is_pinned DESC, n.updated_at DESC`,
      [req.params.groupId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.post('/:groupId', auth, async (req, res) => {
  try {
    const member = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [req.params.groupId, req.user.id]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'No eres miembro' });

    const { title, content, color } = req.body;
    if (!title) return res.status(400).json({ error: 'Titulo requerido' });

    const result = await pool.query(
      'INSERT INTO notes (group_id, user_id, title, content, color) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [req.params.groupId, req.user.id, title, content || '', color || '#FFD93D']
    );

    const note = result.rows[0];
    const userResult = await pool.query('SELECT username, avatar_color FROM users WHERE id = $1', [req.user.id]);
    res.json({ ...note, username: userResult.rows[0].username, avatar_color: userResult.rows[0].avatar_color });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.put('/:groupId/:noteId', auth, async (req, res) => {
  try {
    const { title, content, is_pinned, color } = req.body;
    const result = await pool.query(
      `UPDATE notes SET title = COALESCE($1, title), content = COALESCE($2, content),
       is_pinned = COALESCE($3, is_pinned), color = COALESCE($4, color), updated_at = NOW()
       WHERE id = $5 AND group_id = $6 RETURNING *`,
      [title, content, is_pinned, color, req.params.noteId, req.params.groupId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Nota no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.delete('/:groupId/:noteId', auth, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM notes WHERE id = $1 AND group_id = $2 AND user_id = $3 RETURNING *',
      [req.params.noteId, req.params.groupId, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Nota no encontrada o sin permisos' });
    res.json({ message: 'Nota eliminada' });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
