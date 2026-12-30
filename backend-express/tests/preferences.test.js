import test from 'node:test';
import assert from 'node:assert/strict';
import { rankMovies } from '../src/services/recommendation.service.js';

test('manual preferences remain stronger than a single interaction', () => {
  const movies = [{ _id: 'a', genres: ['g1'] }, { _id: 'b', genres: ['g2'] }];
  const ranked = rankMovies(movies, { genres: ['g1'], interactions: [{ genres: ['g2'] }] });
  assert.equal(ranked[0].movie._id, 'a');
});

test('cold start returns available candidates and penalizes booked movies', () => {
  const movies = [{ _id: 'a', genres: ['g1'] }, { _id: 'b', genres: ['g2'] }];
  assert.equal(rankMovies(movies).length, 2);
  assert.equal(rankMovies(movies, { booked: [movies[0]] })[0].movie._id, 'b');
});
