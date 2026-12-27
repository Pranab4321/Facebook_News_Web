const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const requireAdmin = require('../middleware/adminAuth');
const multer = require('multer');
const ImageKit = require('@imagekit/nodejs');
const { toFile } = require('@imagekit/nodejs');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024, files: 1 } });

function hasAllowedImageSignature(buffer, mimeType) {
  if (mimeType === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mimeType === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

function receiveThumbnail(req, res, next) {
  upload.single('thumbnail')(req, res, error => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ success: false, message: 'Image must be 4 MB or smaller.' });
    }
    return res.status(400).json({ success: false, message: 'Could not read the selected image.' });
  });
}

router.post('/upload-thumbnail', requireAdmin, receiveThumbnail, async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Choose a JPEG, PNG, or WebP image.' });
  if (!['image/jpeg','image/png','image/webp'].includes(req.file.mimetype) || !hasAllowedImageSignature(req.file.buffer, req.file.mimetype)) {
    return res.status(400).json({ success: false, message: 'Upload a valid JPEG, PNG, or WebP image.' });
  }
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;
  if (!privateKey || !urlEndpoint) return res.status(503).json({ success: false, message: 'ImageKit is not configured on the server.' });
  try {
    const ext = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp' }[req.file.mimetype];
    const client = new ImageKit({ privateKey });
    const result = await client.files.upload({
      file: await toFile(req.file.buffer, `headline-thumbnail.${ext}`),
      fileName: `headline-${Date.now()}.${ext}`,
      folder: '/fb-news/headlines',
      useUniqueFileName: true
    });
    const endpointUrl = new URL(urlEndpoint);
    const imageUrl = new URL(result.url);
    if (!result.fileId || endpointUrl.protocol !== 'https:' || imageUrl.protocol !== 'https:' || imageUrl.hostname !== endpointUrl.hostname) {
      throw new Error('ImageKit returned an invalid image URL');
    }
    return res.status(201).json({ success: true, thumbnailUrl: result.url, message: 'Thumbnail uploaded successfully' });
  } catch (error) {
    console.error('ImageKit upload failed:', error.message);
    return res.status(502).json({ success: false, message: 'Image upload failed. Try again or use a thumbnail URL.' });
  }
});

function validateHeadline(body) {
  const { heading, description, fblink, thumbnailUrl = '' } = body || {};
  if (!String(heading || '').trim() || !String(description || '').trim() || !String(fblink || '').trim()) {
    return 'Heading, description, and Facebook link are required';
  }
  for (const value of [fblink, thumbnailUrl]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid protocol');
    } catch (_error) {
      return value === fblink ? 'Invalid Facebook URL' : 'Thumbnail must be a valid HTTP or HTTPS URL';
    }
  }
  return null;
}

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
    const { heading, description, fblink, thumbnailUrl = '' } = req.body;
    
    // Validate required fields
    const validationError = validateHeadline(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    // Validate URL
    const settings = await Settings.create({
      heading,
      description,
      fblink,
      thumbnailUrl: String(thumbnailUrl || '').trim(),
      creatorId: req.admin.id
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

router.patch('/:id', requireAdmin, async (req, res) => {
  try {
    const validationError = validateHeadline(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    const { heading, description, fblink, thumbnailUrl = '' } = req.body;
    const settings = await Settings.findByIdAndUpdate(req.params.id, {
      heading: String(heading).trim(), description: String(description).trim(),
      fblink: String(fblink).trim(), thumbnailUrl: String(thumbnailUrl || '').trim()
    }, { new: true, runValidators: true });
    if (!settings) return res.status(404).json({ success: false, message: 'Headline not found' });
    return res.json({ success: true, message: 'Headline updated successfully', data: settings });
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ success: false, message: 'Headline not found' });
    console.error('Error updating headline:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const settings = await Settings.findByIdAndDelete(req.params.id);
    if (!settings) return res.status(404).json({ success: false, message: 'Headline not found' });
    return res.json({ success: true, message: 'Headline deleted successfully' });
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ success: false, message: 'Headline not found' });
    console.error('Error deleting headline:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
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
