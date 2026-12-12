import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// A bill photo, stored in MongoDB. Kept in its own collection (not inside the expense)
// so listing expenses stays fast: the image bytes are only loaded when someone views the photo.
const receiptImageSchema = new mongoose.Schema(
  {
    household: { type: ObjectId, ref: 'Household', required: true, index: true },
    // Long random string used in the photo's address. Unguessable, so the link itself is the key:
    // the same privacy as a typical photo-hosting link, and it works in a plain <img> tag.
    token: { type: String, required: true, unique: true },
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.model('ReceiptImage', receiptImageSchema);
