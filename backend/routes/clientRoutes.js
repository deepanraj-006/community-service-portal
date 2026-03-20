const express = require('express');
const router = express.Router();
const {
    getAllServices,
    getProvidersByCategory,
    getProviderById,
    createBooking,
    getMyBookings,
    cancelBooking
} = require('../controllers/clientController');
const { protect, authorize } = require('../middleware/authMiddleware');

// ========== PUBLIC ROUTES - No authentication required ==========
router.get('/services', getAllServices);
router.get('/providers/:category', getProvidersByCategory);
router.get('/provider/:id', getProviderById);

// ========== PROTECTED ROUTES - Require login ==========
router.use(protect);
router.use(authorize('client'));

router.post('/bookings', createBooking);
router.get('/bookings', getMyBookings);
router.put('/bookings/:id/cancel', cancelBooking);

module.exports = router;