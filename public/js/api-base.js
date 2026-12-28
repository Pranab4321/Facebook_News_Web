// Live Server previews use the deployed Render API. Render serves the site and API together.
const isLocalPreview = location.protocol === 'http:' && location.port === '5501' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
// const FB_API_BASE = isLocalPreview ? 'https://backend-ot-news.onrender.com/api' : '/api';
const FB_API_BASE = isLocalPreview ? 'https://facebook-news-web.onrender.com/api' : '/api';
