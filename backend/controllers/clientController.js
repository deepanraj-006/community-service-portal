// controllers/clientController.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// @desc    Get all available services
// @route   GET /api/client/services
// @access  Public
exports.getAllServices = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const services = db.prepare(`
            SELECT * FROM services WHERE is_active = 1
        `).all();
        
        res.status(200).json({
            success: true,
            count: services.length,
            services
        });
    } catch (error) {
        console.error('Error fetching services:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching services',
            error: error.message
        });
    }
};

// @desc    Get providers by category
// @route   GET /api/client/providers/:category
// @access  Public
exports.getProvidersByCategory = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { category } = req.params;
        
        const providers = db.prepare(`
            SELECT p.*, u.name, u.email, u.phone 
            FROM providers p
            JOIN users u ON p.user_id = u.id
            WHERE p.service_category = ? AND p.verification_status = 'approved' AND p.is_verified = 1
        `).all(category);
        
        const formattedProviders = providers.map(provider => {
            // Parse pricing
            let pricing = {
                visitCharge: 300,
                hourlyRate: 400,
                emergencyCharge: 500
            };
            
            if (provider.pricing) {
                try {
                    const parsedPricing = JSON.parse(provider.pricing);
                    pricing = { ...pricing, ...parsedPricing };
                } catch (e) {
                    // Use defaults
                }
            }

            return {
                id: provider.id,
                name: provider.name,
                email: provider.email,
                phone: provider.phone,
                serviceCategory: provider.service_category,
                experience: provider.experience,
                serviceArea: provider.service_area,
                skills: JSON.parse(provider.skills || '[]'),
                rating: provider.rating || 0,
                totalJobs: provider.completed_jobs || 0,
                pricing: pricing
            };
        });

        res.status(200).json({
            success: true,
            count: formattedProviders.length,
            category,
            providers: formattedProviders
        });
    } catch (error) {
        console.error('Error fetching providers:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching providers',
            error: error.message
        });
    }
};

// @desc    Get provider details by ID
// @route   GET /api/client/provider/:id
// @access  Public
exports.getProviderById = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { id } = req.params;
        
        console.log('Fetching provider with ID:', id);
        
        const provider = db.prepare(`
            SELECT p.*, u.name, u.email, u.phone, u.created_at
            FROM providers p
            JOIN users u ON p.user_id = u.id
            WHERE p.id = ?
        `).get(id);
        
        if (!provider) {
            console.log('Provider not found with ID:', id);
            return res.status(404).json({
                success: false,
                message: 'Provider not found'
            });
        }

        console.log('Provider found:', provider.name);

        // Parse JSON fields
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

        // Parse pricing from database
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
            provider: {
                id: provider.id,
                name: provider.name,
                email: provider.email,
                phone: provider.phone,
                serviceCategory: provider.service_category,
                experience: provider.experience,
                serviceArea: provider.service_area,
                skills: skills,
                bio: provider.bio || `Professional ${provider.service_category} expert with ${provider.experience} years of experience.`,
                languages: languages,
                rating: provider.rating || 4.8,
                totalReviews: provider.total_reviews || 234,
                completedJobs: provider.completed_jobs || 0,
                pricing: pricing,
                joinedDate: provider.created_at
            }
        });
    } catch (error) {
        console.error('Error fetching provider:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching provider details',
            error: error.message
        });
    }
};

// @desc    Create a new booking
// @route   POST /api/client/bookings
// @access  Private (Client only)
exports.createBooking = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const { 
            providerId, 
            serviceCategory, 
            date, 
            time, 
            address,
            contactNumber,
            description,
            estimatedHours
        } = req.body;
        
        const clientId = req.user.id;

        // Validate required fields
        if (!providerId || !serviceCategory || !date || !address) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields'
            });
        }

        // Get provider details including pricing
        const provider = db.prepare(`
            SELECT * FROM providers WHERE id = ? AND verification_status = 'approved'
        `).get(providerId);
        
        if (!provider) {
            return res.status(404).json({
                success: false,
                message: 'Provider not found or not available'
            });
        }

        // Parse provider pricing
        let pricing = {
            visitCharge: 300,
            hourlyRate: 400,
            emergencyCharge: 500
        };
        
        if (provider.pricing) {
            try {
                const parsedPricing = JSON.parse(provider.pricing);
                pricing = { ...pricing, ...parsedPricing };
            } catch (e) {
                // Use defaults
            }
        }

        // Determine which price to use based on service type
        let basePrice = pricing.emergencyCharge; // Default
        if (description && description.includes('visit')) {
            basePrice = pricing.visitCharge;
        } else if (description && description.includes('hourly')) {
            basePrice = pricing.hourlyRate;
        }

        // Generate booking ID
        const bookingCount = db.prepare('SELECT COUNT(*) as count FROM bookings').get();
        const bookingId = `BKG${String(bookingCount.count + 1).padStart(4, '0')}`;

        // Calculate estimated amount
        const estimatedAmount = basePrice;

        // Create booking
        const stmt = db.prepare(`
            INSERT INTO bookings (
                booking_id, client_id, provider_id, service_category, 
                schedule_date, schedule_time, address, contact_number, description, 
                estimated_hours, status, estimated_amount
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        const result = stmt.run(
            bookingId, clientId, providerId, serviceCategory,
            date, time, address, contactNumber || '', description || '',
            estimatedHours || 1,
            'pending', estimatedAmount
        );

        const booking = db.prepare(`
            SELECT * FROM bookings WHERE id = ?
        `).get(result.lastInsertRowid);

        res.status(201).json({
            success: true,
            message: 'Booking created successfully',
            booking: {
                id: booking.id,
                bookingId: booking.booking_id,
                status: booking.status,
                estimatedAmount: booking.estimated_amount,
                schedule: {
                    date: booking.schedule_date,
                    time: booking.schedule_time
                }
            }
        });

    } catch (error) {
        console.error('Error creating booking:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating booking',
            error: error.message
        });
    }
};

// @desc    Get user's bookings
// @route   GET /api/client/bookings
// @access  Private (Client only)
exports.getMyBookings = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const bookings = db.prepare(`
            SELECT b.*, 
                   p.id as provider_id,
                   u.name as provider_name,
                   u.phone as provider_phone
            FROM bookings b
            JOIN providers p ON b.provider_id = p.id
            JOIN users u ON p.user_id = u.id
            WHERE b.client_id = ?
            ORDER BY b.created_at DESC
        `).all(req.user.id);

        const formattedBookings = bookings.map(booking => ({
            id: booking.id,
            bookingId: booking.booking_id,
            service: booking.service_category,
            providerName: booking.provider_name,
            providerPhone: booking.provider_phone,
            date: booking.schedule_date,
            time: booking.schedule_time,
            address: booking.address,
            status: booking.status,
            estimatedAmount: booking.estimated_amount,
            paymentStatus: booking.payment_status || 'pending',
            createdAt: booking.created_at
        }));

        // Calculate stats
        const totalBookings = formattedBookings.length;
        const pendingBookings = formattedBookings.filter(b => b.status === 'pending').length;
        const confirmedBookings = formattedBookings.filter(b => b.status === 'confirmed').length;
        const completedBookings = formattedBookings.filter(b => b.status === 'completed').length;
        const cancelledBookings = formattedBookings.filter(b => b.status === 'cancelled').length;

        const totalSpent = formattedBookings
            .filter(b => b.status === 'completed')
            .reduce((sum, b) => sum + (b.estimatedAmount || 0), 0);

        res.status(200).json({
            success: true,
            stats: {
                total: totalBookings,
                pending: pendingBookings,
                confirmed: confirmedBookings,
                completed: completedBookings,
                cancelled: cancelledBookings,
                active: pendingBookings + confirmedBookings,
                totalSpent: totalSpent
            },
            count: formattedBookings.length,
            bookings: formattedBookings
        });
    } catch (error) {
        console.error('Error fetching bookings:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching bookings',
            error: error.message
        });
    }
};

// @desc    Cancel a booking
// @route   PUT /api/client/bookings/:id/cancel
// @access  Private (Client only)
exports.cancelBooking = (req, res) => {
    const db = req.app.locals.db;
    
    try {
        const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check if booking belongs to user
        if (booking.client_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to cancel this booking'
            });
        }

        // Check if booking can be cancelled
        if (booking.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: `Cannot cancel booking with status: ${booking.status}. Only pending bookings can be cancelled.`
            });
        }

        db.prepare(`
            UPDATE bookings 
            SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(req.params.id);

        res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully'
        });

    } catch (error) {
        console.error('Error cancelling booking:', error);
        res.status(500).json({
            success: false,
            message: 'Error cancelling booking',
            error: error.message
        });
    }
};