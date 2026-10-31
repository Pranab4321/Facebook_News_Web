const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const requireAdmin = require('../middleware/adminAuth');

// GET latest settings (used by admin preview)
router.get('/', async (req, res) => {
  try {
    const settings = await Settings.findOne().sort({ createdAt: -1 });
    res.json({ success: true, data: settings });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET all settings (used by homepage headlines)
router.get('/headlines', async (req, res) => {
  try {
    const settings = await Settings.find().sort({ createdAt: -1 });
    res.json({ success: true, data: settings });
  } catch (error) {
    console.error('Error fetching headline settings:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// CREATE settings entry
router.put('/', requireAdmin, async (req, res) => {
  try {
    const { heading, description, fblink } = req.body;
    
    // Validate required fields
    if (!heading || !description || !fblink) {
      return res.status(400).json({ 
        success: false, 
        message: 'All fields are required' 
      });
    }

    // Validate URL
    try {
      new URL(fblink);
    } catch (err) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid Facebook URL' 
      });
    }

    const settings = await Settings.create({
      heading,
      description,
      fblink
    });

    res.json({ 
      success: true, 
      message: 'Settings saved successfully',
      data: settings 
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

// DELETE all settings entries
router.delete('/all', requireAdmin, async (_req, res) => {
  try {
    const result = await Settings.deleteMany({});
    res.json({
      success: true,
      message: 'All settings deleted successfully',
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error('Error deleting settings:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

module.exports = router;
