const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Generate JWT Token
const generateToken = (id, role) => {
    return jwt.sign(
        { id, role }, 
        process.env.JWT_SECRET, 
        { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );
};

// @desc    Register a new user (Client)
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { name, email, phone, password } = req.body;

        // Check if user exists
        const existingUser = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User already exists with this email'
            });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Insert user
        const stmt = db.prepare(`
            INSERT INTO users (name, email, phone, password, role) 
            VALUES (?, ?, ?, ?, ?)
        `);
        const result = stmt.run(name, email, phone, hashedPassword, 'client');

        // Get created user
        const user = db.prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?').get(result.lastInsertRowid);

        // Generate token
        const token = generateToken(user.id, user.role);

        res.status(201).json({
            success: true,
            message: 'Registration successful',
            token,
            user
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during registration',
            error: error.message
        });
    }
};

// @desc    Login user (Client/Provider) with approval check for providers
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { email, password } = req.body;

        // Get user with password
        const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
        
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Check password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // 🔥 IMPORTANT: If user is provider, check if approved by admin
        if (user.role === 'provider') {
            const provider = db.prepare(`
                SELECT verification_status, is_verified 
                FROM providers 
                WHERE user_id = ?
            `).get(user.id);
            
            // If no provider profile or not approved
            if (!provider) {
                return res.status(403).json({
                    success: false,
                    message: 'Provider profile not found. Please contact admin.'
                });
            }
            
            if (provider.verification_status !== 'approved') {
                return res.status(403).json({
                    success: false,
                    message: 'Your account is pending admin approval. Please wait for verification.'
                });
            }
            
            if (provider.is_verified !== 1) {
                return res.status(403).json({
                    success: false,
                    message: 'Your account is not verified. Please contact admin.'
                });
            }
        }

        // Remove password from response
        delete user.password;

        // Generate token
        const token = generateToken(user.id, user.role);

        res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during login',
            error: error.message
        });
    }
};

// @desc    Provider registration (Pending admin approval)
// @route   POST /api/auth/provider/register
// @access  Public
exports.registerProvider = async (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { name, email, phone, password, serviceCategory, experience, serviceArea, skills } = req.body;

        // Validate required fields
        if (!name || !email || !phone || !password || !serviceCategory || !experience || !serviceArea) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields'
            });
        }

        // Check if user exists
        const existingUser = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User already exists with this email'
            });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Process skills (convert to JSON string)
        const skillsJson = skills ? JSON.stringify(skills) : '[]';

        // Start transaction to insert user and provider
        const insertUser = db.prepare(`
            INSERT INTO users (name, email, phone, password, role) 
            VALUES (?, ?, ?, ?, ?)
        `);
        
        const insertProvider = db.prepare(`
            INSERT INTO providers (
                user_id, service_category, experience, service_area, 
                skills, verification_status, is_verified
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        const transaction = db.transaction((userData, providerData) => {
            // Insert user first
            const userResult = insertUser.run(...userData);
            
            // Insert provider with pending status
            insertProvider.run(userResult.lastInsertRowid, ...providerData);
            
            return userResult.lastInsertRowid;
        });

        // Execute transaction
        const userId = transaction(
            [name, email, phone, hashedPassword, 'provider'],
            [serviceCategory, parseInt(experience), serviceArea, skillsJson, 'pending', 0]
        );

        // Get created user (without password)
        const user = db.prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?').get(userId);

        // Generate token (optional - can be used to auto-login after registration)
        const token = generateToken(user.id, user.role);

        res.status(201).json({
            success: true,
            message: 'Provider registration successful. Awaiting admin approval.',
            token,
            user
        });

    } catch (error) {
        console.error('Provider registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during registration',
            error: error.message
        });
    }
};

// @desc    Admin login
// @route   POST /api/auth/admin/login
// @access  Public
exports.adminLogin = async (req, res) => {
    try {
        const { adminId, password } = req.body;

        // Check against environment variables
        if (adminId !== process.env.ADMIN_ID || password !== process.env.ADMIN_PASSWORD) {
            return res.status(401).json({
                success: false,
                message: 'Invalid admin credentials'
            });
        }

        const db = req.app.locals.db;
        
        // Check if admin user exists in database
        let admin = db.prepare('SELECT id, name, email, phone, role FROM users WHERE role = ?').get('admin');
        
        // If no admin user, create one
        if (!admin) {
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, salt);
            
            const stmt = db.prepare(`
                INSERT INTO users (name, email, phone, password, role) 
                VALUES (?, ?, ?, ?, ?)
            `);
            const result = stmt.run(
                'Super Admin', 
                'admin@communityservice.com', 
                '0000000000', 
                hashedPassword, 
                'admin'
            );
            
            admin = db.prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?').get(result.lastInsertRowid);
        }

        // Generate token
        const token = generateToken(admin.id, 'admin');

        res.status(200).json({
            success: true,
            message: 'Admin login successful',
            token,
            user: admin
        });

    } catch (error) {
        console.error('Admin login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during admin login',
            error: error.message
        });
    }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
    const db = req.app.locals.db;
    
    try {
        // Get user from database
        const user = db.prepare(`
            SELECT id, name, email, phone, role, created_at 
            FROM users WHERE id = ?
        `).get(req.user.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // If user is provider, get provider details including approval status
        if (user.role === 'provider') {
            const provider = db.prepare(`
                SELECT * FROM providers WHERE user_id = ?
            `).get(user.id);
            
            return res.status(200).json({
                success: true,
                user,
                provider: {
                    ...provider,
                    skills: provider?.skills ? JSON.parse(provider.skills) : []
                }
            });
        }

        res.status(200).json({
            success: true,
            user
        });

    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
};