import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 40 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    // select: false means the hash is never returned unless we ask for it explicitly
    password: { type: String, required: true, select: false },
    household: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null },
    // UPI ID like "asha@okhdfcbank", so flatmates can pay this person back in one tap
    upiId: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
      match: [/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/, 'Enter a valid UPI ID, like name@okhdfcbank'],
    },
    // Vacation mode: chore rotations skip this person until this moment. null = at home.
    awayUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

// What we send to the client (never the password)
userSchema.methods.toPublic = function () {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    household: this.household,
    upiId: this.upiId,
    awayUntil: this.awayUntil,
  };
};

export default mongoose.model('User', userSchema);
