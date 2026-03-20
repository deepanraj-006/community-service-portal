// routes/providerRoutes.js
const express = require('express');
const router = express.Router();
const {
    getDashboardStats,
    getServiceRequests,
    acceptRequest,
    rejectRequest,
    completeBookingWithId,
    verifyBookingId,
    getProfile,
    updateProfile  // Make sure this is imported
} = require('../controllers/providerController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('provider'));

router.get('/dashboard', getDashboardStats);
router.get('/requests', getServiceRequests);
router.put('/requests/:id/accept', acceptRequest);
router.put('/requests/:id/reject', rejectRequest);
router.post('/bookings/verify', verifyBookingId);
router.put('/bookings/complete', completeBookingWithId);
router.get('/profile', getProfile);
router.put('/profile', updateProfile);  // This line must exist

module.exports = router;