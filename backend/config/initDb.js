const { pool } = require('./db');

const initDb = async () => {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        phone VARCHAR(50) DEFAULT '',
        location_lat DECIMAL(10,7) DEFAULT 12.9716,
        location_lng DECIMAL(10,7) DEFAULT 77.5946,
        location_address TEXT DEFAULT '',
        avatar TEXT DEFAULT '',
        meals_saved INTEGER DEFAULT 0,
        food_waste_reduced DECIMAL DEFAULT 0,
        people_helped INTEGER DEFAULT 0,
        co2_reduced DECIMAL DEFAULT 0,
        donations_completed INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS donations (
        id SERIAL PRIMARY KEY,
        donor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        donor_name VARCHAR(255) NOT NULL,
        donor_avatar TEXT DEFAULT '',
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        food_type VARCHAR(50) NOT NULL,
        quantity DECIMAL NOT NULL,
        unit VARCHAR(50) NOT NULL,
        location_lat DECIMAL(10,7) NOT NULL,
        location_lng DECIMAL(10,7) NOT NULL,
        location_address TEXT NOT NULL,
        pickup_time_start TIMESTAMP NOT NULL,
        pickup_time_end TIMESTAMP NOT NULL,
        expiry_date TIMESTAMP NOT NULL,
        status VARCHAR(50) DEFAULT 'available',
        claimed_by INTEGER REFERENCES users(id),
        volunteer_id INTEGER REFERENCES users(id),
        image TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS requests (
        id SERIAL PRIMARY KEY,
        receiver_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        receiver_name VARCHAR(255) NOT NULL,
        donation_id INTEGER REFERENCES donations(id) ON DELETE CASCADE,
        donation_title VARCHAR(255) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        message TEXT DEFAULT '',
        responded_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS deliveries (
        id SERIAL PRIMARY KEY,
        volunteer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        volunteer_name VARCHAR(255) NOT NULL,
        donation_id INTEGER REFERENCES donations(id) ON DELETE CASCADE,
        donation_title VARCHAR(255) NOT NULL,
        pickup_lat DECIMAL(10,7) NOT NULL,
        pickup_lng DECIMAL(10,7) NOT NULL,
        pickup_address TEXT NOT NULL,
        delivery_lat DECIMAL(10,7) NOT NULL,
        delivery_lng DECIMAL(10,7) NOT NULL,
        delivery_address TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'assigned',
        completed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        read BOOLEAN DEFAULT false,
        link TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ Database schema initialised');
  } catch (err) {
    console.error('❌ Schema init error:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { initDb };
