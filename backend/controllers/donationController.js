const { pool } = require('../config/db');
const { createNotificationsForMany } = require('./notificationController');

const formatDonation = (row) => ({
  id: String(row.id),
  donorId: String(row.donor_id),
  donorName: row.donor_name,
  donorAvatar: row.donor_avatar || '',
  title: row.title,
  description: row.description,
  foodType: row.food_type,
  quantity: parseFloat(row.quantity),
  unit: row.unit,
  location: {
    lat: parseFloat(row.location_lat),
    lng: parseFloat(row.location_lng),
    address: row.location_address,
  },
  pickupTimeStart: row.pickup_time_start instanceof Date ? row.pickup_time_start.toISOString() : row.pickup_time_start,
  pickupTimeEnd: row.pickup_time_end instanceof Date ? row.pickup_time_end.toISOString() : row.pickup_time_end,
  expiryDate: row.expiry_date instanceof Date ? row.expiry_date.toISOString() : row.expiry_date,
  status: row.status,
  image: row.image || '',
  createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  claimedBy: row.claimed_by ? String(row.claimed_by) : undefined,
  volunteerId: row.volunteer_id ? String(row.volunteer_id) : undefined,
});

const getDonations = async (req, res) => {
  try {
    const { status, foodType, search } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (foodType && foodType !== 'all') {
      params.push(foodType);
      conditions.push(`food_type = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx} OR donor_name ILIKE $${idx})`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(`SELECT * FROM donations ${where} ORDER BY created_at DESC`, params);

    res.json({ success: true, count: result.rows.length, donations: result.rows.map(formatDonation) });
  } catch (error) {
    console.error('GetDonations error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching donations' });
  }
};

const getDonationById = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM donations WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }
    res.json({ success: true, donation: formatDonation(result.rows[0]) });
  } catch (error) {
    console.error('GetDonationById error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createDonation = async (req, res) => {
  try {
    const { title, description, foodType, quantity, unit, pickupTimeStart, pickupTimeEnd, expiryDate, address, lat, lng } = req.body;

    if (!title || !description || !foodType || !quantity || !unit || !pickupTimeStart || !pickupTimeEnd || !expiryDate) {
      return res.status(400).json({ success: false, message: 'All donation fields are required' });
    }

    const donorLat = lat || req.user.location.lat;
    const donorLng = lng || req.user.location.lng;
    const donorAddress = address || req.user.location.address;

    const result = await pool.query(
      `INSERT INTO donations
        (donor_id, donor_name, donor_avatar, title, description, food_type, quantity, unit,
         location_lat, location_lng, location_address,
         pickup_time_start, pickup_time_end, expiry_date, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'available')
       RETURNING *`,
      [
        req.user.id,
        req.user.name,
        req.user.avatar || '',
        title,
        description,
        foodType,
        parseFloat(quantity),
        unit,
        donorLat,
        donorLng,
        donorAddress,
        new Date(pickupTimeStart),
        new Date(pickupTimeEnd),
        new Date(expiryDate),
      ]
    );

    const donation = result.rows[0];
    res.status(201).json({ success: true, donation: formatDonation(donation) });

    setImmediate(async () => {
      try {
        const recipients = await pool.query(
          `SELECT id FROM users WHERE role IN ('receiver','ngo','volunteer') AND id != $1`,
          [req.user.id]
        );
        const userIds = recipients.rows.map((u) => u.id);
        await createNotificationsForMany(userIds, {
          type: 'new_donation',
          title: 'New food donation available!',
          message: `${req.user.name} just posted "${donation.title}" — ${donation.quantity} ${donation.unit} available near ${donation.location_address.split(',')[0]}.`,
          link: '/browse',
        });
      } catch (err) {
        console.error('Notification broadcast error:', err.message);
      }
    });
  } catch (error) {
    console.error('CreateDonation error:', error);
    res.status(500).json({ success: false, message: 'Server error creating donation' });
  }
};

const updateDonationStatus = async (req, res) => {
  try {
    const { status, claimedBy, volunteerId } = req.body;
    const validStatuses = ['available', 'claimed', 'picked_up', 'delivered', 'expired'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value' });
    }

    const existing = await pool.query('SELECT * FROM donations WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }

    const donation = existing.rows[0];
    if (String(donation.donor_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this donation' });
    }

    const result = await pool.query(
      `UPDATE donations SET status=$1, claimed_by=COALESCE($2, claimed_by), volunteer_id=COALESCE($3, volunteer_id), updated_at=NOW()
       WHERE id=$4 RETURNING *`,
      [status, claimedBy || null, volunteerId || null, req.params.id]
    );

    res.json({ success: true, donation: formatDonation(result.rows[0]) });
  } catch (error) {
    console.error('UpdateDonationStatus error:', error);
    res.status(500).json({ success: false, message: 'Server error updating donation' });
  }
};

const deleteDonation = async (req, res) => {
  try {
    const existing = await pool.query('SELECT * FROM donations WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }

    if (String(existing.rows[0].donor_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this donation' });
    }

    await pool.query('DELETE FROM donations WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Donation deleted successfully' });
  } catch (error) {
    console.error('DeleteDonation error:', error);
    res.status(500).json({ success: false, message: 'Server error deleting donation' });
  }
};

const getMyDonations = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM donations WHERE donor_id = $1 ORDER BY created_at DESC', [req.user.id]);
    res.json({ success: true, donations: result.rows.map(formatDonation) });
  } catch (error) {
    console.error('GetMyDonations error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getDonations, getDonationById, createDonation, updateDonationStatus, deleteDonation, getMyDonations };
