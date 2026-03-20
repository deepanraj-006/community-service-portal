const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const Database = require('better-sqlite3');
const path = require('path');

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require('./routes/authRoutes');
const clientRoutes = require('./routes/clientRoutes');
const providerRoutes = require('./routes/providerRoutes');
const adminRoutes = require('./routes/adminRoutes');

// Create Express app
const app = express();

// Middleware
app.use(cors({
    origin: ['http://localhost:5500', 'http://127.0.0.1:5500', 'null', 'file://'],
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ========== SQLite Database Setup ==========
const db = new Database(path.join(__dirname, 'database.sqlite'), { 
    verbose: console.log 
});
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        phone TEXT,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'client',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS providers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER UNIQUE NOT NULL,
        service_category TEXT NOT NULL,
        experience INTEGER,
        service_area TEXT,
        skills TEXT,
        languages TEXT,
        bio TEXT,
        rating REAL DEFAULT 0,
        total_reviews INTEGER DEFAULT 0,
        completed_jobs INTEGER DEFAULT 0,
        earnings REAL DEFAULT 0,
        verification_status TEXT DEFAULT 'pending',
        is_verified BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        booking_id TEXT UNIQUE,
        client_id INTEGER NOT NULL,
        provider_id INTEGER NOT NULL,
        service_category TEXT NOT NULL,
        description TEXT,
        schedule_date TEXT,
        schedule_time TEXT,
        estimated_hours INTEGER DEFAULT 1,
        address TEXT,
        city TEXT,
        pincode TEXT,
        status TEXT DEFAULT 'pending',
        estimated_amount INTEGER,
        payment_status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        cancelled_at DATETIME,
        FOREIGN KEY (client_id) REFERENCES users(id),
        FOREIGN KEY (provider_id) REFERENCES providers(id)
    );

    CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    icon TEXT,
    description TEXT,
    base_price INTEGER,
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

console.log('✅ SQLite Database initialized');

// Make db available to routes
app.locals.db = db;

// Insert default services if empty
const serviceCount = db.prepare('SELECT COUNT(*) as count FROM services').get();
if (serviceCount.count === 0) {
    const insertService = db.prepare(`
        INSERT INTO services (name, category, icon, description, base_price) 
        VALUES (?, ?, ?, ?, ?)
    `);
    
    const services = [
        ['Plumbing', 'Plumbing', '🚰', 'Fix leaks, install fittings and maintain smooth water flow', 399],
        ['Electrical', 'Electrical', '💡', 'Safe wiring, appliance installation and troubleshooting', 499],
        ['AC Repair', 'AC Repair', '❄️', 'Cooling solutions, servicing and gas refilling', 599],
        ['Cleaning', 'Cleaning', '🧹', 'Deep home cleaning and housekeeping services', 299],
        ['Carpentry', 'Carpentry', '🔨', 'Furniture repair and custom woodwork', 449],
        ['Painting', 'Painting', '🎨', 'Interior and exterior painting services', 699]
    ];
    
    services.forEach(s => insertService.run(...s));
    console.log('✅ Default services added');
}
// Routes
app.use('/api/auth', authRoutes);
app.use('/api/client', clientRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/admin', adminRoutes);

// Test route
app.get('/', (req, res) => {
    res.json({ 
        message: 'Welcome to Community Service Portal API',
        status: 'Server is running',
        database: 'SQLite Connected'
    });
});

app.get('/api/test', (req, res) => {
    res.json({ 
        success: true, 
        message: 'API is working!',
        database: 'SQLite Connected',
        timestamp: new Date().toISOString()
    });
});

// Start server
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
    console.log(`✅ Server is running on port ${PORT}`);
    console.log(`📍 Test the API: http://localhost:${PORT}/api/test`);
});

process.on('unhandledRejection', (err) => {
    console.log('❌ Unhandled Rejection:', err);
    server.close(() => process.exit(1));
});