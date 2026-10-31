const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');

async function requireAdmin(req, res, next) {
  const authHeader = req.get('authorization') || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ success: false, message: 'Admin sign-in required' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return res.status(503).json({ success: false, message: 'Admin authentication is not configured' });
  }

  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch (_error) {
    return res.status(401).json({ success: false, message: 'Admin session is invalid or expired' });
  }

  if (payload.role !== 'admin' || !payload.id) {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }

  try {
    const admin = await Admin.findById(payload.id).select('approvalStatus +initialAdmin');
    if (!admin) {
      return res.status(401).json({ success: false, message: 'Admin account no longer exists' });
    }
    if (!admin.initialAdmin && admin.approvalStatus !== 'approved') {
      return res.status(403).json({ success: false, message: 'Admin approval is required' });
    }

    req.admin = { id: admin._id.toString(), role: payload.role };
    return next();
  } catch (error) {
    console.error('Admin session verification error:', error);
    return res.status(503).json({ success: false, message: 'Unable to verify admin access' });
  }
}

module.exports = requireAdmin;
