const express = require('express');
const router = express.Router();
const {
    getStats,
    getPendingProviders,
    getAllProviders,
    approveProvider,
    rejectProvider,
    getAllClients,
    getAllBookings
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin'));

router.get('/stats', getStats);
router.get('/providers/pending', getPendingProviders);
router.get('/providers', getAllProviders);
router.put('/providers/:id/approve', approveProvider);
router.put('/providers/:id/reject', rejectProvider);
router.get('/clients', getAllClients);
router.get('/bookings', getAllBookings);

module.exports = router;