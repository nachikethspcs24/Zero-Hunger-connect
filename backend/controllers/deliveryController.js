const { pool } = require('../config/db');

const formatDelivery = (row) => ({
  id: String(row.id),
  volunteerId: String(row.volunteer_id),
  volunteerName: row.volunteer_name,
  donationId: String(row.donation_id),
  donationTitle: row.donation_title,
  pickupLocation: {
    lat: parseFloat(row.pickup_lat),
    lng: parseFloat(row.pickup_lng),
    address: row.pickup_address,
  },
  deliveryLocation: {
    lat: parseFloat(row.delivery_lat),
    lng: parseFloat(row.delivery_lng),
    address: row.delivery_address,
  },
  status: row.status,
  completedAt: row.completed_at ? (row.completed_at instanceof Date ? row.completed_at.toISOString() : row.completed_at) : null,
  createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
});

const getMyDeliveries = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM deliveries WHERE volunteer_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ success: true, deliveries: result.rows.map(formatDelivery) });
  } catch (error) {
    console.error('GetMyDeliveries error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching deliveries' });
  }
};

const createDelivery = async (req, res) => {
  try {
    const { donationId, deliveryAddress, deliveryLat, deliveryLng } = req.body;

    const donationResult = await pool.query('SELECT * FROM donations WHERE id = $1', [donationId]);
    if (donationResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }

    const donation = donationResult.rows[0];
    if (donation.status !== 'available' && donation.status !== 'claimed') {
      return res.status(400).json({ success: false, message: 'Donation is not available for delivery' });
    }

    const result = await pool.query(
      `INSERT INTO deliveries
        (volunteer_id, volunteer_name, donation_id, donation_title,
         pickup_lat, pickup_lng, pickup_address,
         delivery_lat, delivery_lng, delivery_address, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'assigned')
       RETURNING *`,
      [
        req.user.id,
        req.user.name,
        donation.id,
        donation.title,
        donation.location_lat,
        donation.location_lng,
        donation.location_address,
        deliveryLat || 12.9352,
        deliveryLng || 77.6245,
        deliveryAddress || 'Koramangala, Bengaluru, Karnataka',
      ]
    );

    await pool.query(
      `UPDATE donations SET volunteer_id=$1, status='picked_up', updated_at=NOW() WHERE id=$2`,
      [req.user.id, donation.id]
    );

    res.status(201).json({ success: true, delivery: formatDelivery(result.rows[0]) });
  } catch (error) {
    console.error('CreateDelivery error:', error);
    res.status(500).json({ success: false, message: 'Server error creating delivery' });
  }
};

const updateDeliveryStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['assigned', 'picked_up', 'in_transit', 'delivered'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const existing = await pool.query('SELECT * FROM deliveries WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Delivery not found' });
    }

    const delivery = existing.rows[0];
    if (String(delivery.volunteer_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const completedAt = status === 'delivered' ? new Date() : null;
    const result = await pool.query(
      `UPDATE deliveries SET status=$1, completed_at=COALESCE($2, completed_at), updated_at=NOW() WHERE id=$3 RETURNING *`,
      [status, completedAt, req.params.id]
    );

    if (status === 'delivered') {
      await pool.query(`UPDATE donations SET status='delivered', updated_at=NOW() WHERE id=$1`, [delivery.donation_id]);
    }

    res.json({ success: true, delivery: formatDelivery(result.rows[0]) });
  } catch (error) {
    console.error('UpdateDeliveryStatus error:', error);
    res.status(500).json({ success: false, message: 'Server error updating delivery' });
  }
};

module.exports = { getMyDeliveries, createDelivery, updateDeliveryStatus };
