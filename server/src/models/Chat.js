import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  matchId: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  name: String,
  text: String,
}, { timestamps: true, versionKey: false });

chatSchema.index({ matchId: 1, createdAt: -1 });

export default mongoose.model('Chat', chatSchema);