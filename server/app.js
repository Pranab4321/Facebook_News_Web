const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const cors = require('cors');
const connectDatabase = require('./database');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.get('/api/health', (_req, res) => res.json({ success: true, service: 'FB News API' }));
app.use('/api', async (_req, res, next) => {
  try {
    await connectDatabase();
    next();
  } catch (_error) {
    res.status(503).json({ success: false, message: 'Database unavailable. Check the backend database configuration.' });
  }
});
app.use('/api/settings', require('./routes/settings'));
app.use('/api/reporters', require('./routes/reporters'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'API route not found' }));
// Also serve the same frontend when running locally at http://localhost:5000.
app.use(express.static(path.join(__dirname, '../public')));

module.exports = app;
