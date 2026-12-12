import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const historySchema = new mongoose.Schema(
  {
    doneBy: { type: ObjectId, ref: 'User', required: true },
    doneAt: { type: Date, default: Date.now },
    points: { type: Number, required: true },
  },
  { _id: false }
);

const choreSchema = new mongoose.Schema(
  {
    household: { type: ObjectId, ref: 'Household', required: true, index: true },
    title: { type: String, required: [true, 'Chore name is required'], trim: true, maxlength: 60 },
    frequency: { type: String, enum: ['daily', 'weekly', 'monthly'], default: 'weekly' },
    // How much effort the chore takes. Used for the fairness leaderboard.
    points: { type: Number, min: 1, max: 5, default: 2 },
    // The order in which members take turns. rotation[currentIndex] is whose turn it is.
    rotation: [{ type: ObjectId, ref: 'User' }],
    currentIndex: { type: Number, default: 0 },
    dueDate: { type: Date, required: true },
    history: [historySchema],
  },
  { timestamps: true }
);

export default mongoose.model('Chore', choreSchema);
