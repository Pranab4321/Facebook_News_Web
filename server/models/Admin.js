
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const AdminSchema = new mongoose.Schema({
  initialAdmin: {
    type: Boolean,
    default: true,
    immutable: true,
    select: false
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'unapproved'],
    default: 'pending',
    required: true
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    minlength: 3,
    maxlength: 32,
    match: /^[a-z0-9._-]+$/
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254
  },

  password: {
    type: String,
    required: true,
    minlength: 12,
    maxlength: 128,
    select: false
  },

  confirmPassword: {
    type: String,
    required: true,
    minlength: 12,
    maxlength: 128,
    select: false
  }
}, {
  timestamps: true
});

// Public registration creates only the first administrator, including during races.
AdminSchema.index(
  { initialAdmin: 1 },
  { unique: true, partialFilterExpression: { initialAdmin: true } }
);

// Check that password and confirmPassword match
AdminSchema.pre('validate', function () {
  if (
    this.isNew ||
    this.isModified('password') ||
    this.isModified('confirmPassword')
  ) {
    if (this.password !== this.confirmPassword) {
      this.invalidate(
        'confirmPassword',
        'Passwords do not match'
      );
    }
  }
});

// Hash password before saving
AdminSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  this.password = await bcrypt.hash(this.password, 12);

  // Do not persist the confirmation password
  this.confirmPassword = undefined;
});

module.exports = mongoose.model('Admin', AdminSchema);
