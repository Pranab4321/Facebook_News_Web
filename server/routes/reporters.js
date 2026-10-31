const express = require('express');
const router = express.Router();
const Reporter = require('../models/Reporter');
const requireAdmin = require('../middleware/adminAuth');
const {
  notifyOnApplicationSubmitted,
  notifyApplicantOnApproval
} = require('../services/notifications');

function onlyDigits(value = '') {
  return String(value).replace(/\D/g, '');
}

// GET all reporter applications
router.get('/', requireAdmin, async (req, res) => {
  try {
    const reporters = await Reporter.find().sort({ submittedAt: -1 });
    res.json({
      success: true,
      count: reporters.length,
      data: reporters
    });
  } catch (error) {
    console.error('Error fetching reporters:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// GET single reporter application by ID
router.get('/:id', requireAdmin, async (req, res) => {
  try {
    const reporter = await Reporter.findById(req.params.id);

    if (!reporter) {
      return res.status(404).json({
        success: false,
        message: 'Reporter application not found'
      });
    }

    res.json({
      success: true,
      data: reporter
    });
  } catch (error) {
    console.error('Error fetching reporter:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// POST new reporter application
router.post('/', async (req, res) => {
  try {
    const { fullName, phone, email, address, pin, idproof, message } = req.body;

    // Validate required fields
    if (!fullName || !phone || !address || !pin || !idproof) {
      return res.status(400).json({
        success: false,
        message: 'Required fields: fullName, phone, address, pin, idproof'
      });
    }

    // Validate PIN code (6 digits)
    if (!/^[0-9]{6}$/.test(pin)) {
      return res.status(400).json({
        success: false,
        message: 'PIN code must be exactly 6 digits'
      });
    }

    // Validate phone (at least 10 digits)
    const phoneDigits = onlyDigits(phone);
    if (phoneDigits.length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid phone number'
      });
    }

    // Validate email if provided
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address'
      });
    }

    // Create new reporter application
    const reporter = await Reporter.create({
      fullName,
      phone: phoneDigits,
      email: email || undefined,
      address,
      pin,
      idproof,
      message: message || undefined
    });

    const notificationWarnings = await notifyOnApplicationSubmitted(reporter);

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      data: reporter,
      notifications: {
        sent: notificationWarnings.length === 0,
        warnings: notificationWarnings
      }
    });
  } catch (error) {
    console.error('Error submitting application:', error);

    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// UPDATE reporter application status (for admin confirm/approval)
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;

    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status value'
      });
    }

    const reporter = await Reporter.findById(req.params.id);
    if (!reporter) {
      return res.status(404).json({
        success: false,
        message: 'Reporter application not found'
      });
    }

    const previousStatus = reporter.status;
    reporter.status = status;
    await reporter.save();

    let notificationWarnings = [];
    if (status === 'approved' && previousStatus !== 'approved') {
      notificationWarnings = await notifyApplicantOnApproval(reporter);
    }

    res.json({
      success: true,
      message: 'Application status updated',
      data: reporter,
      notifications: {
        sent: notificationWarnings.length === 0,
        warnings: notificationWarnings
      }
    });
  } catch (error) {
    console.error('Error updating reporter:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// DELETE reporter application
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const reporter = await Reporter.findByIdAndDelete(req.params.id);

    if (!reporter) {
      return res.status(404).json({
        success: false,
        message: 'Reporter application not found'
      });
    }

    res.json({
      success: true,
      message: 'Application deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting reporter:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

module.exports = router;
