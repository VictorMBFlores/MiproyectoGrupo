const express = require('express');
const pool = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/:userId', auth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM user_schedules WHERE user_id = $1 ORDER BY day_of_week, start_time',
      [req.params.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.get('/group/:groupId', auth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT us.*, u.username, u.display_name, u.avatar_color
       FROM user_schedules us
       INNER JOIN users u ON us.user_id = u.id
       INNER JOIN group_members gm ON gm.user_id = u.id AND gm.group_id = $1
       ORDER BY us.day_of_week, us.start_time`,
      [req.params.groupId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const { subject, group_name, day_of_week, start_time, end_time, classroom, professor, color } = req.body;
    if (!subject || day_of_week === undefined || !start_time || !end_time) {
      return res.status(400).json({ error: 'Materia, dia, hora inicio y hora fin son requeridos' });
    }
    const result = await pool.query(
      `INSERT INTO user_schedules (user_id, subject, group_name, day_of_week, start_time, end_time, classroom, professor, color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.user.id, subject, group_name || '', day_of_week, start_time, end_time, classroom || '', professor || '', color || '#6C63FF']
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.put('/:id', auth, async (req, res) => {
  try {
    const { subject, group_name, day_of_week, start_time, end_time, classroom, professor, color } = req.body;
    const result = await pool.query(
      `UPDATE user_schedules SET subject = COALESCE($1, subject), group_name = COALESCE($2, group_name),
       day_of_week = COALESCE($3, day_of_week),
       start_time = COALESCE($4, start_time), end_time = COALESCE($5, end_time),
       classroom = COALESCE($6, classroom), professor = COALESCE($7, professor), color = COALESCE($8, color)
       WHERE id = $9 AND user_id = $10 RETURNING *`,
      [subject, group_name, day_of_week, start_time, end_time, classroom, professor, color, req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'No encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM user_schedules WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'No encontrado' });
    res.json({ message: 'Eliminado' });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
