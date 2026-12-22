const mongoose = require('mongoose');
const { centsToDollars, MAX_CENTS } = require('../utils/money');

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    weeklyBudgetCents: {
      type: Number,
      default: null,
      min: 1,
      max: MAX_CENTS,
      validate: (value) => value == null || Number.isSafeInteger(value)
    },
    passwordHash: {
      type: String,
      select: false,
      required: true
    }
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    ret.weeklyBudget = ret.weeklyBudgetCents == null ? null : centsToDollars(ret.weeklyBudgetCents);
    delete ret.weeklyBudgetCents;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
