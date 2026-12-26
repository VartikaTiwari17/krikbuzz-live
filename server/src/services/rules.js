export const BUCKETS = ['0-5', '6-10', '11+'];

export const bucketIndex = runs => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);

// Sahi bucket 10, padosi bucket 3, baaki 0
export function pointsFor(bucket, runs) {
  const picked = BUCKETS.indexOf(bucket);
  if (picked < 0) return 0;
  const distance = Math.abs(picked - bucketIndex(runs));
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}