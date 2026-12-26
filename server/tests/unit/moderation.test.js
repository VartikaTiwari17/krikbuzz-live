import test from 'node:test';
import assert from 'node:assert/strict';

delete process.env.GROQ_API_KEY; // sirf local filter test ho, LLM call nahi
const { isAbusive } = await import('../../src/services/moderation.js');

test('local filter blocks clear abuse', async () => {
  assert.equal(await isAbusive('you are a stupid idiot'), true);
  assert.equal(await isAbusive('just go die'), true);
});

test('normal cricket banter passes', async () => {
  assert.equal(await isAbusive('What a six!'), false);
  assert.equal(await isAbusive('Terrible shot, but good over'), false);
});