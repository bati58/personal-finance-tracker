const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  _id: String, // Only the digest of the opaque browser cookie is persisted.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true, expires: 0 }
});

module.exports = mongoose.model('Session', sessionSchema);
