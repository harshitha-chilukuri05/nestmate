import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

export const NOTE_COLORS = ['yellow', 'blue', 'green', 'pink', 'purple', 'grey'];

// A sticky note on the household's shared board: Wi-Fi password, house rules, landlord's number...
const noteSchema = new mongoose.Schema(
  {
    household: { type: ObjectId, ref: 'Household', required: true, index: true },
    title: { type: String, trim: true, maxlength: [60, 'Keep the title under 60 characters'], default: '' },
    body: { type: String, trim: true, maxlength: [2000, 'Keep the note under 2000 characters'], default: '' },
    color: { type: String, enum: NOTE_COLORS, default: 'yellow' },
    pinned: { type: Boolean, default: false },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    updatedBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.model('Note', noteSchema);
