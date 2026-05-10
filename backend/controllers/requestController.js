const { pool } = require('../config/db');
const { createNotification } = require('./notificationController');

const formatRequest = (row) => ({
  id: String(row.id),
  receiverId: String(row.receiver_id),
  receiverName: row.receiver_name,
  donationId: String(row.donation_id),
  donationTitle: row.donation_title,
  status: row.status,
  message: row.message || '',
  createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  respondedAt: row.responded_at ? (row.responded_at instanceof Date ? row.responded_at.toISOString() : row.responded_at) : undefined,
});

const createRequest = async (req, res) => {
  try {
    const { donationId, message } = req.body;

    if (!donationId) {
      return res.status(400).json({ success: false, message: 'Donation ID is required' });
    }

    const donationResult = await pool.query('SELECT * FROM donations WHERE id = $1', [donationId]);
    if (donationResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }

    const donation = donationResult.rows[0];
    if (donation.status !== 'available') {
      return res.status(400).json({ success: false, message: 'This donation is no longer available' });
    }

    if (String(donation.donor_id) === String(req.user.id)) {
      return res.status(400).json({ success: false, message: 'You cannot request your own donation' });
    }

    const existingReq = await pool.query(
      `SELECT id FROM requests WHERE receiver_id=$1 AND donation_id=$2 AND status='pending'`,
      [req.user.id, donationId]
    );
    if (existingReq.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'You already have a pending request for this donation' });
    }

    const result = await pool.query(
      `INSERT INTO requests (receiver_id, receiver_name, donation_id, donation_title, message)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, req.user.name, donationId, donation.title, message || '']
    );

    res.status(201).json({ success: true, request: formatRequest(result.rows[0]) });

    setImmediate(async () => {
      try {
        await createNotification({
          userId: donation.donor_id,
          type: 'request_received',
          title: 'Someone requested your food!',
          message: `${req.user.name} has requested "${donation.title}". Go to Requests to accept or decline.`,
          link: '/requests',
        });
      } catch (err) {
        console.error('Notification error:', err.message);
      }
    });
  } catch (error) {
    console.error('CreateRequest error:', error);
    res.status(500).json({ success: false, message: 'Server error creating request' });
  }
};

const getRequests = async (req, res) => {
  try {
    const user = req.user;
    let rows = [];

    if (user.role === 'donor' || user.role === 'ngo') {
      const myDonations = await pool.query('SELECT id FROM donations WHERE donor_id = $1', [user.id]);
      const donationIds = myDonations.rows.map((d) => d.id);

      let received = [];
      if (donationIds.length > 0) {
        const receivedResult = await pool.query(
          `SELECT * FROM requests WHERE donation_id = ANY($1) ORDER BY created_at DESC`,
          [donationIds]
        );
        received = receivedResult.rows;
      }

      let sent = [];
      if (user.role === 'ngo') {
        const sentResult = await pool.query(
          `SELECT * FROM requests WHERE receiver_id = $1 ORDER BY created_at DESC`,
          [user.id]
        );
        sent = sentResult.rows;
      }

      const seen = new Set();
      rows = [...received, ...sent].filter((r) => {
        if (seen.has(r.id)) return false;
        seen.add(r.id);
        return true;
      });
    } else {
      const result = await pool.query(
        `SELECT * FROM requests WHERE receiver_id = $1 ORDER BY created_at DESC`,
        [user.id]
      );
      rows = result.rows;
    }

    res.json({ success: true, requests: rows.map(formatRequest) });
  } catch (error) {
    console.error('GetRequests error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching requests' });
  }
};

const respondToRequest = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be "accepted" or "rejected"' });
    }

    const reqResult = await pool.query('SELECT * FROM requests WHERE id = $1', [req.params.id]);
    if (reqResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    const request = reqResult.rows[0];
    const donationResult = await pool.query('SELECT * FROM donations WHERE id = $1', [request.donation_id]);
    const donation = donationResult.rows[0];

    if (!donation || String(donation.donor_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to respond to this request' });
    }

    const updated = await pool.query(
      `UPDATE requests SET status=$1, responded_at=NOW(), updated_at=NOW() WHERE id=$2 RETURNING *`,
      [status, req.params.id]
    );

    if (status === 'accepted') {
      await pool.query(
        `UPDATE donations SET status='claimed', claimed_by=$1, updated_at=NOW() WHERE id=$2`,
        [request.receiver_id, request.donation_id]
      );
      await pool.query(
        `UPDATE requests SET status='rejected', responded_at=NOW(), updated_at=NOW()
         WHERE donation_id=$1 AND id != $2 AND status='pending'`,
        [request.donation_id, req.params.id]
      );
    }

    res.json({ success: true, request: formatRequest(updated.rows[0]) });

    setImmediate(async () => {
      try {
        if (status === 'accepted') {
          await createNotification({
            userId: request.receiver_id,
            type: 'request_accepted',
            title: 'Your food request was accepted!',
            message: `Great news! Your request for "${request.donation_title}" has been accepted. Please coordinate pickup with the donor.`,
            link: '/requests',
          });
        } else {
          await createNotification({
            userId: request.receiver_id,
            type: 'request_rejected',
            title: 'Food request update',
            message: `Your request for "${request.donation_title}" was not approved this time. Browse other available donations.`,
            link: '/browse',
          });
        }
      } catch (err) {
        console.error('Notification error:', err.message);
      }
    });
  } catch (error) {
    console.error('RespondToRequest error:', error);
    res.status(500).json({ success: false, message: 'Server error responding to request' });
  }
};

const getRequestHistory = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM requests WHERE receiver_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, requests: result.rows.map(formatRequest) });
  } catch (error) {
    console.error('GetRequestHistory error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { createRequest, getRequests, respondToRequest, getRequestHistory };
