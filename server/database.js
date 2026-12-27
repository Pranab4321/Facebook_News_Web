const mongoose = require('mongoose');
let connectionPromise;

async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI || (!process.env.NETLIFY ? 'mongodb://localhost:27017/fbnewschannel' : '');
    if (!uri) throw new Error('MONGODB_URI is required');
    connectionPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 5
    }).catch(error => {
      connectionPromise = undefined;
      throw error;
    });
  }
  return connectionPromise;
}

module.exports = connectDatabase;
