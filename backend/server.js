require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { connectDB } = require('./config/db');
const { initDb } = require('./config/initDb');

const authRoutes = require('./routes/auth');
const donationRoutes = require('./routes/donations');
const requestRoutes = require('./routes/requests');
const dashboardRoutes = require('./routes/dashboard');
const deliveryRoutes = require('./routes/deliveries');
const userRoutes = require('./routes/users');
const notificationRoutes = require('./routes/notifications');

const { startExpiryChecker, runExpiryCheck } = require('./jobs/expiryChecker');

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      origin.includes('localhost') ||
      origin.includes('replit.dev') ||
      origin.includes('replit.app') ||
      origin.includes('127.0.0.1')
    ) {
      return callback(null, true);
    }
    callback(null, true);
  },
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Zero Hunger Connect API is running', timestamp: new Date() });
});

app.use('/api/auth', authRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/deliveries', deliveryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);

app.post('/api/admin/run-expiry-check', async (req, res) => {
  await runExpiryCheck();
  res.json({ success: true, message: 'Expiry check completed' });
});

// Serve built React frontend in production
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  app.use((req, res) => {
    res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
  });
}

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

const start = async () => {
  await connectDB();
  await initDb();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Backend server running on http://localhost:${PORT}`);
    console.log(`📡 API available at http://localhost:${PORT}/api`);
  });
  startExpiryChecker();
};

start();
