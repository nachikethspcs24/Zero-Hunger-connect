const { pool } = require('../config/db');

const getDashboardData = async (req, res) => {
  try {
    const userId = req.user.id;

    const [myDonationsRes, myRequestsRes, availableDonationsRes, completedRes] = await Promise.all([
      pool.query('SELECT * FROM donations WHERE donor_id=$1 ORDER BY created_at DESC LIMIT 3', [userId]),
      pool.query('SELECT * FROM requests WHERE receiver_id=$1 ORDER BY created_at DESC LIMIT 3', [userId]),
      pool.query(`SELECT * FROM donations WHERE status='available' ORDER BY created_at DESC LIMIT 3`),
      pool.query(`SELECT * FROM donations WHERE donor_id=$1 AND status IN ('delivered','claimed','picked_up')`, [userId]),
    ]);

    const completedDonations = completedRes.rows;
    const totalKgEquivalent = completedDonations.reduce((sum, d) => {
      const qty = parseFloat(d.quantity);
      const kgFactor = d.unit === 'kg' ? qty : d.unit === 'lbs' ? qty * 0.453 : qty * 0.3;
      return sum + kgFactor;
    }, 0);

    const impactStats = {
      mealsSaved: Math.round(totalKgEquivalent * 2),
      foodWasteReduced: parseFloat(totalKgEquivalent.toFixed(1)),
      peopleHelped: Math.round(totalKgEquivalent * 0.8),
      co2Reduced: parseFloat((totalKgEquivalent * 0.75).toFixed(2)),
      donationsCompleted: completedDonations.length,
    };

    const formatDonation = (d) => ({
      id: String(d.id),
      donorId: String(d.donor_id),
      donorName: d.donor_name,
      donorAvatar: d.donor_avatar || '',
      title: d.title,
      foodType: d.food_type,
      quantity: parseFloat(d.quantity),
      unit: d.unit,
      status: d.status,
      location: { lat: parseFloat(d.location_lat), lng: parseFloat(d.location_lng), address: d.location_address },
      pickupTimeStart: d.pickup_time_start instanceof Date ? d.pickup_time_start.toISOString() : d.pickup_time_start,
      pickupTimeEnd: d.pickup_time_end instanceof Date ? d.pickup_time_end.toISOString() : d.pickup_time_end,
      expiryDate: d.expiry_date instanceof Date ? d.expiry_date.toISOString() : d.expiry_date,
      description: d.description,
      createdAt: d.created_at instanceof Date ? d.created_at.toISOString() : d.created_at,
    });

    const formatRequest = (r) => ({
      id: String(r.id),
      receiverId: String(r.receiver_id),
      receiverName: r.receiver_name,
      donationId: String(r.donation_id),
      donationTitle: r.donation_title,
      status: r.status,
      message: r.message || '',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
      respondedAt: r.responded_at ? (r.responded_at instanceof Date ? r.responded_at.toISOString() : r.responded_at) : undefined,
    });

    res.json({
      success: true,
      data: {
        userStats: impactStats,
        myDonations: myDonationsRes.rows.map(formatDonation),
        myRequests: myRequestsRes.rows.map(formatRequest),
        availableDonations: availableDonationsRes.rows.map(formatDonation),
      },
    });
  } catch (error) {
    console.error('GetDashboardData error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching dashboard data' });
  }
};

const getUserStats = async (req, res) => {
  try {
    const userId = req.user.id;
    const [total, active, completed, requests] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM donations WHERE donor_id=$1', [userId]),
      pool.query(`SELECT COUNT(*) FROM donations WHERE donor_id=$1 AND status='available'`, [userId]),
      pool.query(`SELECT COUNT(*) FROM donations WHERE donor_id=$1 AND status IN ('delivered','claimed')`, [userId]),
      pool.query('SELECT COUNT(*) FROM requests WHERE receiver_id=$1', [userId]),
    ]);

    res.json({
      success: true,
      stats: {
        totalDonations: parseInt(total.rows[0].count, 10),
        activeDonations: parseInt(active.rows[0].count, 10),
        completedDonations: parseInt(completed.rows[0].count, 10),
        totalRequests: parseInt(requests.rows[0].count, 10),
      },
    });
  } catch (error) {
    console.error('GetUserStats error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getPlatformStats = async (req, res) => {
  try {
    const [totalDonationsRes, totalUsersRes, deliveredRes] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM donations'),
      pool.query('SELECT COUNT(*) FROM users'),
      pool.query(`SELECT quantity, unit FROM donations WHERE status IN ('delivered','claimed','picked_up')`),
    ]);

    const totalKg = deliveredRes.rows.reduce((sum, d) => {
      const qty = parseFloat(d.quantity);
      const kgFactor = d.unit === 'kg' ? qty : d.unit === 'lbs' ? qty * 0.453 : qty * 0.3;
      return sum + kgFactor;
    }, 0);

    res.json({
      success: true,
      platformStats: {
        mealsSaved: Math.round(totalKg * 2),
        foodWasteReduced: parseFloat(totalKg.toFixed(1)),
        peopleHelped: Math.round(totalKg * 0.8),
        co2Reduced: parseFloat((totalKg * 0.75).toFixed(2)),
        donationsCompleted: deliveredRes.rows.length,
        totalDonations: parseInt(totalDonationsRes.rows[0].count, 10),
        totalUsers: parseInt(totalUsersRes.rows[0].count, 10),
      },
    });
  } catch (error) {
    console.error('GetPlatformStats error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getDashboardData, getUserStats, getPlatformStats };
