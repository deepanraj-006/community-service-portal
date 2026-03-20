// controllers/providerController.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// @desc    Get provider dashboard stats
// @route   GET /api/provider/dashboard
// @access  Private (Provider only)
exports.getDashboardStats = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const providerId = req.user.providerId;

        const bookings = db.prepare(`
            SELECT * FROM bookings WHERE provider_id = ?
        `).all(providerId);

        const totalJobs = bookings.length;
        const pendingRequests = bookings.filter(b => b.status === 'pending').length;
        const completedJobs = bookings.filter(b => b.status === 'completed').length;
        const totalEarnings = bookings
            .filter(b => b.status === 'completed')
            .reduce((sum, b) => sum + (b.estimated_amount || 0), 0);

        res.status(200).json({
            success: true,
            stats: {
                totalJobs,
                pendingRequests,
                completedJobs,
                totalEarnings
            }
        });
    } catch (error) {
        console.error('Error getting dashboard stats:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching dashboard stats',
            error: error.message
        });
    }
};

// @desc    Get all service requests for provider
// @route   GET /api/provider/requests
// @access  Private (Provider only)
exports.getServiceRequests = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const providerId = req.user.providerId;

        const requests = db.prepare(`
            SELECT b.*, u.name as client_name, u.phone as client_phone 
            FROM bookings b
            JOIN users u ON b.client_id = u.id
            WHERE b.provider_id = ?
            ORDER BY b.created_at DESC
        `).all(providerId);

        const formattedRequests = requests.map(req => ({
            id: req.id,
            bookingId: req.booking_id,
            clientName: req.client_name,
            clientPhone: req.client_phone,
            service: req.service_category,
            date: req.schedule_date,
            time: req.schedule_time,
            address: req.address,
            status: req.status,
            estimatedAmount: req.estimated_amount,
            createdAt: req.created_at
        }));

        res.status(200).json({
            success: true,
            count: formattedRequests.length,
            requests: formattedRequests
        });
    } catch (error) {
        console.error('Error fetching requests:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching service requests',
            error: error.message
        });
    }
};

// @desc    Accept a booking request
// @route   PUT /api/provider/requests/:id/accept
// @access  Private (Provider only)
exports.acceptRequest = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.provider_id !== req.user.providerId) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to accept this booking'
            });
        }

        if (booking.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: `Cannot accept booking with status: ${booking.status}`
            });
        }

        db.prepare(`
            UPDATE bookings 
            SET status = 'confirmed'
            WHERE id = ?
        `).run(req.params.id);

        res.status(200).json({
            success: true,
            message: 'Booking accepted successfully'
        });
    } catch (error) {
        console.error('Error accepting request:', error);
        res.status(500).json({
            success: false,
            message: 'Error accepting request',
            error: error.message
        });
    }
};

// @desc    Reject a booking request
// @route   PUT /api/provider/requests/:id/reject
// @access  Private (Provider only)
exports.rejectRequest = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.provider_id !== req.user.providerId) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to reject this booking'
            });
        }

        if (booking.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: `Cannot reject booking with status: ${booking.status}`
            });
        }

        db.prepare(`
            UPDATE bookings 
            SET status = 'rejected'
            WHERE id = ?
        `).run(req.params.id);

        res.status(200).json({
            success: true,
            message: 'Booking rejected successfully'
        });
    } catch (error) {
        console.error('Error rejecting request:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting request',
            error: error.message
        });
    }
};

// @desc    Complete a booking with Booking ID verification
// @route   PUT /api/provider/bookings/complete
// @access  Private (Provider only)
exports.completeBookingWithId = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { bookingId } = req.body;
        const providerId = req.user.providerId;

        if (!bookingId) {
            return res.status(400).json({
                success: false,
                message: 'Please provide Booking ID'
            });
        }

        const booking = db.prepare(`
            SELECT * FROM bookings WHERE booking_id = ? AND provider_id = ?
        `).get(bookingId, providerId);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found with this ID'
            });
        }

        if (booking.status !== 'confirmed') {
            return res.status(400).json({
                success: false,
                message: `Cannot complete booking with status: ${booking.status}`
            });
        }

        db.prepare(`
            UPDATE bookings 
            SET status = 'completed', payment_status = 'paid'
            WHERE id = ?
        `).run(booking.id);

        db.prepare(`
            UPDATE providers 
            SET completed_jobs = completed_jobs + 1,
                earnings = earnings + ?
            WHERE id = ?
        `).run(booking.estimated_amount || 0, providerId);

        res.status(200).json({
            success: true,
            message: 'Booking completed successfully!'
        });

    } catch (error) {
        console.error('Error completing booking:', error);
        res.status(500).json({
            success: false,
            message: 'Error completing booking',
            error: error.message
        });
    }
};

// @desc    Verify Booking ID
// @route   POST /api/provider/bookings/verify
// @access  Private (Provider only)
exports.verifyBookingId = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { bookingId } = req.body;
        const providerId = req.user.providerId;

        if (!bookingId) {
            return res.status(400).json({
                success: false,
                message: 'Please provide Booking ID'
            });
        }

        const booking = db.prepare(`
            SELECT b.*, u.name as client_name
            FROM bookings b
            JOIN users u ON b.client_id = u.id
            WHERE b.booking_id = ? AND b.provider_id = ?
        `).get(bookingId, providerId);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'No booking found with this ID for your account'
            });
        }

        if (booking.status !== 'confirmed') {
            return res.status(400).json({
                success: false,
                message: `This booking is ${booking.status}. Only confirmed bookings can be completed.`
            });
        }

        res.status(200).json({
            success: true,
            message: 'Booking verified successfully',
            booking: {
                bookingId: booking.booking_id,
                clientName: booking.client_name,
                service: booking.service_category,
                date: booking.schedule_date,
                amount: booking.estimated_amount
            }
        });

    } catch (error) {
        console.error('Error verifying booking:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying booking',
            error: error.message
        });
    }
};

// @desc    Get provider profile
// @route   GET /api/provider/profile
// @access  Private (Provider only)
exports.getProfile = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const provider = db.prepare(`
            SELECT p.*, u.name, u.email, u.phone, u.created_at
            FROM providers p
            JOIN users u ON p.user_id = u.id
            WHERE p.id = ?
        `).get(req.user.providerId);

        if (!provider) {
            return res.status(404).json({
                success: false,
                message: 'Provider profile not found'
            });
        }

        // Parse JSON fields safely
        let skills = [];
        let languages = [];
        let pricing = {
            visitCharge: 300,
            hourlyRate: 400,
            emergencyCharge: 500
        };
        
        try {
            skills = provider.skills ? JSON.parse(provider.skills) : [];
        } catch (e) {
            skills = [];
        }

        try {
            languages = provider.languages ? JSON.parse(provider.languages) : [];
        } catch (e) {
            languages = [];
        }

        // Parse pricing if it exists
        if (provider.pricing) {
            try {
                const parsedPricing = JSON.parse(provider.pricing);
                pricing = { ...pricing, ...parsedPricing };
            } catch (e) {
                console.log('Error parsing pricing, using defaults');
            }
        }

        res.status(200).json({
            success: true,
            profile: {
                id: provider.id,
                name: provider.name,
                email: provider.email,
                phone: provider.phone || '',
                serviceCategory: provider.service_category,
                experience: provider.experience || 0,
                serviceArea: provider.service_area || '',
                skills: skills,
                languages: languages,
                bio: provider.bio || '',
                rating: provider.rating || 0,
                completedJobs: provider.completed_jobs || 0,
                earnings: provider.earnings || 0,
                pricing: pricing,
                joinedDate: provider.created_at,
                verificationStatus: provider.verification_status || 'pending'
            }
        });
    } catch (error) {
        console.error('Error fetching profile:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching profile',
            error: error.message
        });
    }
};

// @desc    Update provider profile
// @route   PUT /api/provider/profile
// @access  Private (Provider only)
exports.updateProfile = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const {
            name,
            phone,
            serviceCategory,
            experience,
            serviceArea,
            languages,
            skills,
            bio,
            pricing
        } = req.body;

        console.log('Updating profile - received pricing:', pricing);

        const providerId = req.user.providerId;
        const userId = req.user.id;

        // Update user table
        db.prepare(`
            UPDATE users 
            SET name = ?, phone = ?
            WHERE id = ?
        `).run(name, phone, userId);

        // Prepare JSON fields
        const skillsJson = JSON.stringify(skills || []);
        const languagesJson = JSON.stringify(languages || []);
        
        // Prepare pricing JSON
        const pricingJson = JSON.stringify(pricing || {
            visitCharge: 300,
            hourlyRate: 400,
            emergencyCharge: 500
        });

        // Update provider table with pricing
        db.prepare(`
            UPDATE providers 
            SET service_category = ?,
                experience = ?,
                service_area = ?,
                skills = ?,
                languages = ?,
                bio = ?,
                pricing = ?
            WHERE id = ?
        `).run(
            serviceCategory,
            experience,
            serviceArea,
            skillsJson,
            languagesJson,
            bio || '',
            pricingJson,
            providerId
        );

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully'
        });

    } catch (error) {
        console.error('Error updating profile:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating profile',
            error: error.message
        });
    }
};