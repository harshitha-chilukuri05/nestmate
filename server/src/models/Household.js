import mongoose from 'mongoose';

const householdSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Household name is required'], trim: true, maxlength: 40 },
    // Short code flatmates type in to join, e.g. "K7Q2MX"
    inviteCode: { type: String, required: true, unique: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export default mongoose.model('Household', householdSchema);
