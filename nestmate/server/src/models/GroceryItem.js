import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const groceryItemSchema = new mongoose.Schema(
  {
    household: { type: ObjectId, ref: 'Household', required: true, index: true },
    name: { type: String, required: [true, 'Item name is required'], trim: true, maxlength: 50 },
    quantity: { type: String, trim: true, maxlength: 20, default: '' },
    addedBy: { type: ObjectId, ref: 'User', required: true },
    bought: { type: Boolean, default: false },
    boughtBy: { type: ObjectId, ref: 'User' },
    boughtAt: { type: Date },
    // The expense created when this item was paid for, if a price was entered
    expense: { type: ObjectId, ref: 'Expense' },
  },
  { timestamps: true }
);

export default mongoose.model('GroceryItem', groceryItemSchema);
