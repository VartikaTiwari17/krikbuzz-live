import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema({
  matchId: String,
  seq: Number,
  game: Number,
  innings: Number,
  over: Number,
  ball: Number,
  batter: String,
  bowler: String,
  runs: Number,
  extra: { type: String, enum: ['wide', 'noball', null], default: null },
  extraRuns: Number,
  wicket: Boolean,
  commentary: { type: String, default: '' },
}, { timestamps: true, versionKey: false });

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, game: 1, innings: 1, seq: 1 });

export default mongoose.model('Ball', ballSchema);