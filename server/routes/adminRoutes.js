const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const requireAdmin = require('../middleware/adminAuth');

const router = express.Router();
const MIN_PASSWORD_LENGTH = 12;

function issueToken(admin) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }

  return jwt.sign(
    { id: admin._id.toString(), role: 'admin' },
    secret,
    { expiresIn: '1h' }
  );
}

function publicAdmin(admin) {
  return {
    id: admin._id,
    username: admin.username,
    email: admin.email
  };
}

router.get('/registration-status', async (_req, res) => {
  try {
    const hasAdmin = Boolean(await Admin.exists({}));
    return res.json({
      success: true,
      registrationOpen: !hasAdmin,
      accessRequestsEnabled: hasAdmin
    });
  } catch (error) {
    console.error('Admin setup status error:', error);
    return res.status(500).json({ success: false, message: 'Unable to check admin setup status' });
  }
});

// Public registration is only available for the first admin account.
router.post('/register', async (req, res) => {
  try {
    if (await Admin.exists({})) {
      return res.status(403).json({
        success: false,
        registrationOpen: false,
        message: 'Admin registration is closed. Please sign in.'
      });
    }

    const body = req.body || {};
    const username = String(body.username || '').trim().toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens'
      });
    }
    if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: `Password must be ${MIN_PASSWORD_LENGTH}–128 characters`
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match' });
    }

    // Check configuration before creating the account so setup cannot leave an unusable admin.
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      return res.status(503).json({
        success: false,
        message: 'Admin authentication is not configured on the server'
      });
    }

    const admin = await Admin.create({
      initialAdmin: true,
      approvalStatus: 'approved',
      username,
      email,
      password,
      confirmPassword
    });
    const token = issueToken(admin);

    return res.status(201).json({
      success: true,
      message: 'Admin account created successfully',
      token,
      admin: publicAdmin(admin)
    });
  } catch (error) {
    console.error('Admin registration error:', error);

    if (error.code === 11000) {
      if (error.keyPattern?.initialAdmin || error.keyValue?.initialAdmin) {
        return res.status(403).json({
          success: false,
          registrationOpen: false,
          message: 'Admin registration is closed. Please sign in.'
        });
      }
      return res.status(409).json({ success: false, message: 'Username or email already exists' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: error.message });
    }

    return res.status(500).json({ success: false, message: 'Server error during registration' });
  }
});

// Once initial setup is complete, public sign-ups are stored as pending requests.
// They receive no session and cannot sign in until an administrator approves them.
router.post('/request-access', async (req, res) => {
  try {
    if (!(await Admin.exists({}))) {
      return res.status(409).json({
        success: false,
        registrationOpen: true,
        message: 'Initial admin setup has not been completed yet'
      });
    }

    const body = req.body || {};
    const username = String(body.username || '').trim().toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens'
      });
    }
    if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: `Password must be ${MIN_PASSWORD_LENGTH}–128 characters`
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match' });
    }

    await Admin.create({
      initialAdmin: false,
      approvalStatus: 'pending',
      username,
      email,
      password,
      confirmPassword
    });

    return res.status(202).json({
      success: true,
      pending: true,
      message: 'Access request submitted. An admin must approve it before you can sign in.'
    });
  } catch (error) {
    console.error('Admin access request error:', error);
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Username or email already exists' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: error.message });
    }
    return res.status(500).json({ success: false, message: 'Server error while requesting admin access' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const body = req.body || {};
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    const admin = await Admin.findOne({ username }).select('+password +initialAdmin');
    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }
    if (!admin.initialAdmin && admin.approvalStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Admin access is awaiting approval. You can sign in after an admin approves your request.'
      });
    }

    return res.json({
      success: true,
      message: 'Login successful',
      token: issueToken(admin),
      admin: publicAdmin(admin)
    });
  } catch (error) {
    console.error('Admin login error:', error);
    return res.status(500).json({ success: false, message: 'Server error during login' });
  }
});

router.get('/access-requests', requireAdmin, async (_req, res) => {
  try {
    const requests = await Admin.find({ initialAdmin: false, approvalStatus: 'pending' })
      .select('username email createdAt')
      .sort({ createdAt: 1 });
    return res.json({ success: true, data: requests });
  } catch (error) {
    console.error('Admin access request list error:', error);
    return res.status(500).json({ success: false, message: 'Unable to load access requests' });
  }
});

router.put('/access-requests/:id', requireAdmin, async (req, res) => {
  try {
    const action = String(req.body?.action || '').toLowerCase();
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be approve or reject' });
    }

    const pendingRequest = { _id: req.params.id, initialAdmin: false, approvalStatus: 'pending' };
    if (action === 'approve') {
      const admin = await Admin.findOneAndUpdate(
        pendingRequest,
        { approvalStatus: 'approved' },
        { new: true, runValidators: true }
      ).select('username email');
      if (!admin) {
        return res.status(404).json({ success: false, message: 'Pending access request not found' });
      }
      return res.json({ success: true, message: `${admin.username} can now sign in` });
    }

    const deleted = await Admin.findOneAndDelete(pendingRequest);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Pending access request not found' });
    }
    return res.json({ success: true, message: 'Access request rejected' });
  } catch (error) {
    console.error('Admin access request decision error:', error);
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Pending access request not found' });
    }
    return res.status(500).json({ success: false, message: 'Unable to update access request' });
  }
});

// The management list includes pending, approved, and previously unapproved admins.
router.get('/accounts', requireAdmin, async (_req, res) => {
  try {
    const accounts = await Admin.find({})
      .select('username email approvalStatus createdAt +initialAdmin')
      .sort({ initialAdmin: -1, createdAt: 1 });

    return res.json({
      success: true,
      data: accounts.map(({ _id, username, email, approvalStatus, createdAt, initialAdmin }) => ({
        id: _id,
        username,
        email,
        approvalStatus: initialAdmin ? 'approved' : approvalStatus,
        createdAt,
        isInitialAdmin: Boolean(initialAdmin)
      }))
    });
  } catch (error) {
    console.error('Admin account list error:', error);
    return res.status(500).json({ success: false, message: 'Unable to load admin accounts' });
  }
});

router.put('/accounts/:id', requireAdmin, async (req, res) => {
  try {
    const action = String(req.body?.action || '').toLowerCase();
    if (!['approve', 'unapprove', 'ignore'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Action must be approve, unapprove, or ignore'
      });
    }

    if (action === 'ignore') {
      const ignored = await Admin.findOneAndDelete({
        _id: req.params.id,
        initialAdmin: false,
        approvalStatus: 'pending'
      });
      if (ignored) {
        return res.json({ success: true, message: 'Registration request ignored' });
      }
    } else {
      const nextStatus = action === 'approve' ? 'approved' : 'unapproved';
      const currentStatuses = action === 'approve' ? ['pending', 'unapproved'] : ['approved'];
      const updated = await Admin.findOneAndUpdate(
        {
          _id: req.params.id,
          initialAdmin: false,
          approvalStatus: { $in: currentStatuses }
        },
        { approvalStatus: nextStatus },
        { new: true, runValidators: true }
      ).select('username approvalStatus');

      if (updated) {
        return res.json({
          success: true,
          message: action === 'approve'
            ? `${updated.username} is approved as an admin`
            : `${updated.username} is unapproved`
        });
      }
    }

    const existing = await Admin.findById(req.params.id).select('approvalStatus +initialAdmin');
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }
    if (existing.initialAdmin) {
      return res.status(403).json({ success: false, message: 'The primary admin account cannot be changed here' });
    }
    return res.status(409).json({
      success: false,
      message: action === 'ignore'
        ? 'Only a pending registration can be ignored'
        : `Admin is already ${existing.approvalStatus}`
    });
  } catch (error) {
    console.error('Admin account update error:', error);
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }
    return res.status(500).json({ success: false, message: 'Unable to update admin account' });
  }
});

router.delete('/accounts/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Admin.findOneAndDelete({
      _id: req.params.id,
      initialAdmin: false,
      approvalStatus: 'unapproved'
    });
    if (deleted) {
      return res.json({ success: true, message: 'Admin account deleted' });
    }

    const existing = await Admin.findById(req.params.id).select('approvalStatus +initialAdmin');
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }
    if (existing.initialAdmin) {
      return res.status(403).json({ success: false, message: 'The primary admin account cannot be deleted' });
    }
    return res.status(409).json({
      success: false,
      message: existing.approvalStatus === 'approved'
        ? 'Unapprove this admin before deleting the account'
        : 'Only an unapproved admin can be deleted'
    });
  } catch (error) {
    console.error('Admin account deletion error:', error);
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }
    return res.status(500).json({ success: false, message: 'Unable to delete admin account' });
  }
});

router.get('/me', requireAdmin, async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin.id).select('username email');
    if (!admin) {
      return res.status(401).json({ success: false, message: 'Admin account no longer exists' });
    }

    return res.json({ success: true, admin: publicAdmin(admin) });
  } catch (error) {
    console.error('Admin session check error:', error);
    return res.status(500).json({ success: false, message: 'Unable to verify admin session' });
  }
});

module.exports = router;
