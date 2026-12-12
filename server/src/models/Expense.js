import mongoose from 'mongoose';
import { CATEGORY_IDS } from '../utils/categories.js';

const { ObjectId } = mongoose.Schema.Types;

const expenseSchema = new mongoose.Schema(
  {
    household: { type: ObjectId, ref: 'Household', required: true, index: true },
    description: { type: String, required: [true, 'Description is required'], trim: true, maxlength: 100 },
    // Rupees, rounded to 2 decimals. Balance maths converts this to paise (integers).
    amount: { type: Number, required: true, min: [0.01, 'Amount must be more than 0'] },
    paidBy: { type: ObjectId, ref: 'User', required: true },
    splitAmong: [{ type: ObjectId, ref: 'User', required: true }],
    // A settlement is a repayment between two flatmates, recorded as an expense
    // paid by the debtor and "shared" only by the creditor, which cancels the debt.
    isSettlement: { type: Boolean, default: false },
    // What kind of spending this is, for the Insights page. Settlements have no category.
    category: { type: String, enum: CATEGORY_IDS },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    date: { type: Date, default: Date.now },
    // Optional photo of the bill. New photos are stored in MongoDB (see models/ReceiptImage.js).
    receipt: {
      type: new mongoose.Schema(
        {
          url: { type: String, required: true },
          publicId: { type: String, required: true },
          storage: { type: String, enum: ['mongo', 'cloudinary', 'local'], required: true }, // older versions used cloudinary/local
        },
        { _id: false }
      ),
      default: undefined,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Expense', expenseSchema);
