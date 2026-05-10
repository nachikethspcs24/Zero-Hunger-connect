const { pool } = require('../config/db');

const getAllUsers = async (req, res) => {
  try {
    const { role } = req.query;
    const params = [];
    let where = '';

    if (role) {
      params.push(role);
      where = `WHERE role = $1`;
    }

    const usersRes = await pool.query(
      `SELECT id, name, email, role, phone, location_lat, location_lng, location_address, avatar, created_at FROM users ${where} ORDER BY created_at DESC`,
      params
    );

    const donorIds = usersRes.rows.filter((u) => u.role === 'donor' || u.role === 'ngo').map((u) => u.id);
    const countMap = {};

    if (donorIds.length > 0) {
      const countRes = await pool.query(
        `SELECT donor_id, COUNT(*) as count FROM donations WHERE donor_id = ANY($1) GROUP BY donor_id`,
        [donorIds]
      );
      countRes.rows.forEach((r) => { countMap[r.donor_id] = parseInt(r.count, 10); });
    }

    const formatted = usersRes.rows.map((u) => ({
      id: String(u.id),
      name: u.name,
      role: u.role,
      avatar: u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.name}`,
      location: { lat: parseFloat(u.location_lat), lng: parseFloat(u.location_lng), address: u.location_address },
      phone: u.phone,
      donationsPosted: countMap[u.id] || 0,
      impactStats: { mealsSaved: 0, foodWasteReduced: 0, peopleHelped: 0, co2Reduced: 0, donationsCompleted: 0 },
      joinedAt: u.created_at instanceof Date ? u.created_at.toISOString() : u.created_at,
    }));

    res.json({ success: true, users: formatted, total: formatted.length });
  } catch (error) {
    console.error('GetAllUsers error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching users' });
  }
};

module.exports = { getAllUsers };
