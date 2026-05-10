const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized — no token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const result = await pool.query(
      'SELECT id, name, email, role, phone, location_lat, location_lng, location_address, avatar, created_at FROM users WHERE id = $1',
      [decoded.id]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const row = result.rows[0];
    req.user = {
      _id: row.id,
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      phone: row.phone,
      avatar: row.avatar,
      location: {
        lat: parseFloat(row.location_lat),
        lng: parseFloat(row.location_lng),
        address: row.location_address,
      },
      createdAt: row.created_at,
    };

    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Not authorized — invalid token' });
  }
};

module.exports = { protect };
