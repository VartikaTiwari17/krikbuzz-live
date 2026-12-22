import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  matchId: String,
  game: Number,
  innings: Number,
  over: Number,
  bucket: { type: String, enum: ['0-5', '6-10', '11+'] },
  points: { type: Number, default: null },
}, { timestamps: true });

schema.index({ userId: 1, matchId: 1, game: 1, innings: 1, over: 1 }, { unique: true });

export default mongoose.model('Prediction', schema);