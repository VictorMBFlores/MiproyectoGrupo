const express = require('express');
const pool = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

router.post('/', auth, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Nombre del grupo requerido' });

    const colors = ['#FF6B6B', '#6C63FF', '#4ECDC4', '#FFD93D', '#A8E6CF', '#FF8B94', '#6C5CE7', '#00B894', '#E17055', '#0984E3'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    let inviteCode = generateCode();

    let attempts = 0;
    while (attempts < 10) {
      const exists = await pool.query('SELECT id FROM groups WHERE invite_code = $1', [inviteCode]);
      if (exists.rows.length === 0) break;
      inviteCode = generateCode();
      attempts++;
    }

    const result = await pool.query(
      'INSERT INTO groups (name, description, invite_code, created_by, avatar_color) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name, description || '', inviteCode, req.user.id, color]
    );

    const group = result.rows[0];
    await pool.query(
      'INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)',
      [group.id, req.user.id, 'admin']
    );

    res.json(group);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.post('/join', auth, async (req, res) => {
  try {
    const { invite_code } = req.body;
    if (!invite_code) return res.status(400).json({ error: 'Codigo de invitacion requerido' });

    const result = await pool.query('SELECT * FROM groups WHERE invite_code = $1', [invite_code.toUpperCase()]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Grupo no encontrado con ese codigo' });
    }

    const group = result.rows[0];
    const already = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [group.id, req.user.id]
    );
    if (already.rows.length > 0) {
      return res.status(400).json({ error: 'Ya eres miembro de este grupo' });
    }

    await pool.query(
      'INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)',
      [group.id, req.user.id, 'member']
    );

    res.json(group);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.get('/', auth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT g.*, gm.role FROM groups g
       INNER JOIN group_members gm ON g.id = gm.group_id
       WHERE gm.user_id = $1
       ORDER BY g.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const member = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'No eres miembro de este grupo' });

    const result = await pool.query('SELECT * FROM groups WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Grupo no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.get('/:id/members', auth, async (req, res) => {
  try {
    const member = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'No eres miembro' });

    const result = await pool.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_color, gm.role, gm.joined_at
       FROM group_members gm
       INNER JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = $1
       ORDER BY gm.joined_at`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

router.delete('/:id/leave', auth, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM group_members WHERE group_id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ message: 'Has abandonado el grupo' });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
