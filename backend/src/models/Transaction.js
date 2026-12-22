const mongoose = require('mongoose');
const { centsToDollars, MAX_CENTS } = require('../utils/money');

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ['credit', 'debit'],
      required: true
    },
    amountCents: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_CENTS,
      validate: Number.isSafeInteger
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64
    },
    note: { type: String, trim: true, maxlength: 180, default: '' },
    date: {
      type: Date,
      required: true
    }
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, date: -1, _id: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1, _id: -1 });

transactionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    ret.amount = centsToDollars(ret.amountCents);
    delete ret._id;
    delete ret.__v;
    delete ret.amountCents;
    return ret;
  }
});

module.exports = mongoose.model('Transaction', transactionSchema);
