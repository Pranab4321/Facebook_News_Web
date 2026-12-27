const serverless = require('serverless-http');
const app = require('../../app');
const handle = serverless(app);

exports.handler = (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  // Handle both the public rewrite and the function's direct URL.
  const path = event.path.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '/api');
  return handle({ ...event, path }, context);
};
