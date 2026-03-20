// Get dashboard stats
exports.getStats = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const totalClients = db.prepare('SELECT COUNT(*) as count FROM users WHERE role = ?').get('client').count;
        const totalProviders = db.prepare('SELECT COUNT(*) as count FROM users WHERE role = ?').get('provider').count;
        const pendingRequests = db.prepare('SELECT COUNT(*) as count FROM bookings WHERE status = ?').get('pending').count;
        const completedServices = db.prepare('SELECT COUNT(*) as count FROM bookings WHERE status = ?').get('completed').count;

        res.json({
            success: true,
            stats: { totalClients, totalProviders, pendingRequests, completedServices }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get pending providers
exports.getPendingProviders = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const providers = db.prepare(`
            SELECT p.*, u.name, u.email, u.phone 
            FROM providers p
            JOIN users u ON p.user_id = u.id
            WHERE p.verification_status = 'pending'
        `).all();
        
        res.json({ success: true, providers });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get all providers
exports.getAllProviders = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const providers = db.prepare(`
            SELECT p.*, u.name, u.email, u.phone 
            FROM providers p
            JOIN users u ON p.user_id = u.id
        `).all();
        
        res.json({ success: true, providers });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Approve provider
exports.approveProvider = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const result = db.prepare(`
            UPDATE providers 
            SET verification_status = 'approved', is_verified = 1 
            WHERE id = ?
        `).run(req.params.id);
        
        if (result.changes === 0) {
            return res.status(404).json({ success: false, message: 'Provider not found' });
        }

        res.json({ success: true, message: 'Provider approved successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Reject provider
exports.rejectProvider = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const result = db.prepare(`
            UPDATE providers 
            SET verification_status = 'rejected', is_verified = 0 
            WHERE id = ?
        `).run(req.params.id);
        
        if (result.changes === 0) {
            return res.status(404).json({ success: false, message: 'Provider not found' });
        }

        res.json({ success: true, message: 'Provider rejected' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get all clients
exports.getAllClients = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const clients = db.prepare(`
            SELECT id, name, email, phone, created_at 
            FROM users WHERE role = 'client'
        `).all();
        
        res.json({ success: true, clients });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get all bookings
exports.getAllBookings = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const bookings = db.prepare(`
            SELECT b.*, 
                   client.name as client_name,
                   provider_user.name as provider_name
            FROM bookings b
            JOIN users client ON b.client_id = client.id
            JOIN providers p ON b.provider_id = p.id
            JOIN users provider_user ON p.user_id = provider_user.id
            ORDER BY b.created_at DESC
        `).all();

        res.json({ success: true, bookings });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};