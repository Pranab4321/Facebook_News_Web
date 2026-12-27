const app = require('./app');
const connectDatabase = require('./database');
const PORT = process.env.PORT || 5000;

connectDatabase().then(() => {
  app.listen(PORT, () => console.log('Server running on port ' + PORT));
}).catch(() => {
  console.error('MongoDB connection failed. Check MONGODB_URI and database access.');
  process.exitCode = 1;
});
