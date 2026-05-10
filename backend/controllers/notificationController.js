const { pool } = require('../config/db');

const createNotification = async ({ userId, type, title, message, link = '' }) => {
  try {
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, link) VALUES ($1,$2,$3,$4,$5)`,
      [userId, type, title, message, link]
    );
  } catch (err) {
    console.error('Failed to create notification:', err.message);
  }
};

const createNotificationsForMany = async (userIds, { type, title, message, link = '' }) => {
  try {
    if (!userIds || userIds.length === 0) return;
    const values = userIds.map((_, i) => `($${i * 5 + 1},$${i * 5 + 2},$${i * 5 + 3},$${i * 5 + 4},$${i * 5 + 5})`).join(',');
    const params = userIds.flatMap((uid) => [uid, type, title, message, link]);
    await pool.query(`INSERT INTO notifications (user_id, type, title, message, link) VALUES ${values}`, params);
  } catch (err) {
    console.error('Failed to bulk-create notifications:', err.message);
  }
};

const getNotifications = async (req, res) => {
  try {
    const notifResult = await pool.query(
      `SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30`,
      [req.user.id]
    );
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE user_id=$1 AND read=false`,
      [req.user.id]
    );

    const formatted = notifResult.rows.map((n) => ({
      id: String(n.id),
      type: n.type,
      title: n.title,
      message: n.message,
      read: n.read,
      link: n.link || '',
      createdAt: n.created_at instanceof Date ? n.created_at.toISOString() : n.created_at,
    }));

    res.json({ success: true, notifications: formatted, unreadCount: parseInt(countResult.rows[0].count, 10) });
  } catch (error) {
    console.error('GetNotifications error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const markAsRead = async (req, res) => {
  try {
    await pool.query(`UPDATE notifications SET read=true WHERE id=$1 AND user_id=$2`, [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('MarkAsRead error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const markAllAsRead = async (req, res) => {
  try {
    await pool.query(`UPDATE notifications SET read=true WHERE user_id=$1 AND read=false`, [req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('MarkAllAsRead error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const clearAll = async (req, res) => {
  try {
    await pool.query(`DELETE FROM notifications WHERE user_id=$1`, [req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('ClearAll error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { createNotification, createNotificationsForMany, getNotifications, markAsRead, markAllAsRead, clearAll };
