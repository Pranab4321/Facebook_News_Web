// Live Server serves the frontend on 5501. Express handles local API requests on 5000.
const isLocalPreview = location.protocol === 'http:' && location.port === '5501' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
// const FB_API_BASE = isLocalPreview ? `http://${location.hostname}:5000/api` : '/api';
const FB_API_BASE = isLocalPreview ? `https://backend-ot-news.onrender.com/api` : '/api';
