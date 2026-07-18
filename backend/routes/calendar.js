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

    const { month, year } = req.query;
    let query = `
      SELECT e.*, u.username, u.avatar_color
      FROM calendar_events e
      INNER JOIN users u ON e.user_id = u.id
      WHERE e.group_id = $1
    `;
    const params = [req.params.groupId];

    if (month && year) {
      query += ` AND EXTRACT(MONTH FROM e.event_date) = $2 AND EXTRACT(YEAR FROM e.event_date) = $3`;
      params.push(month, year);
    }
    query += ' ORDER BY e.event_date, e.event_time';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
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

    const { title, description, event_date, event_time, event_type, color } = req.body;
    if (!title || !event_date) {
      return res.status(400).json({ error: 'Titulo y fecha son requeridos' });
    }

    const result = await pool.query(
      `INSERT INTO calendar_events (group_id, user_id, title, description, event_date, event_time, event_type, color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [req.params.groupId, req.user.id, title, description || '', event_date, event_time || null, event_type || 'event', color || '#6C63FF']
    );

    const event = result.rows[0];
    const userResult = await pool.query('SELECT username, avatar_color FROM users WHERE id = $1', [req.user.id]);
    res.json({ ...event, username: userResult.rows[0].username, avatar_color: userResult.rows[0].avatar_color });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.put('/:groupId/:eventId', auth, async (req, res) => {
  try {
    const member = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [req.params.groupId, req.user.id]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'No eres miembro' });

    const { title, description, event_date, event_time, event_type, color } = req.body;
    const result = await pool.query(
      `UPDATE calendar_events SET title = COALESCE($1, title), description = COALESCE($2, description),
       event_date = COALESCE($3, event_date), event_time = COALESCE($4, event_time),
       event_type = COALESCE($5, event_type), color = COALESCE($6, color)
       WHERE id = $7 AND group_id = $8 RETURNING *`,
      [title, description, event_date, event_time, event_type, color, req.params.eventId, req.params.groupId]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Evento no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.delete('/:groupId/:eventId', auth, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM calendar_events WHERE id = $1 AND group_id = $2 AND user_id = $3 RETURNING *',
      [req.params.eventId, req.params.groupId, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Evento no encontrado o sin permisos' });
    res.json({ message: 'Evento eliminado' });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
