const { pool } = require('../config/db');
const { createNotification } = require('../controllers/notificationController');

const INTERVAL_MS = 60 * 60 * 1000;

const runExpiryCheck = async () => {
  try {
    const now = new Date();

    const expiredRes = await pool.query(
      `SELECT * FROM donations WHERE status IN ('available','claimed') AND (pickup_time_end < $1 OR expiry_date < $1)`,
      [now]
    );

    if (expiredRes.rows.length === 0) {
      console.log(`[ExpiryChecker] ${now.toISOString()} — No donations to expire.`);
      return;
    }

    console.log(`[ExpiryChecker] ${now.toISOString()} — Expiring ${expiredRes.rows.length} donation(s)...`);

    const ids = expiredRes.rows.map((d) => d.id);
    await pool.query(`UPDATE donations SET status='expired', updated_at=NOW() WHERE id = ANY($1)`, [ids]);

    for (const donation of expiredRes.rows) {
      const wasUnclaimed = donation.status === 'available';
      await createNotification({
        userId: donation.donor_id,
        type: 'new_donation',
        title: wasUnclaimed ? 'Your donation listing has expired' : 'Claimed donation pickup window has passed',
        message: wasUnclaimed
          ? `"${donation.title}" was not claimed before the pickup window ended. You can post a new donation anytime.`
          : `"${donation.title}" was claimed but the pickup window has now passed. Please follow up with the receiver if needed.`,
        link: '/dashboard',
      });
    }

    console.log(`[ExpiryChecker] Done — ${expiredRes.rows.length} donation(s) marked as expired.`);
  } catch (err) {
    console.error('[ExpiryChecker] Error during expiry check:', err.message);
  }
};

const startExpiryChecker = () => {
  runExpiryCheck();
  const timer = setInterval(runExpiryCheck, INTERVAL_MS);
  if (timer.unref) timer.unref();
  console.log('[ExpiryChecker] Scheduled — runs every hour.');
};

module.exports = { startExpiryChecker, runExpiryCheck };
