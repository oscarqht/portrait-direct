import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAngle} from '../src/rotation.ts';

test('rotation angles preserve slider endpoints and wrap through full turns',()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI])assert.equal(normalizeAngle(angle),angle);
  assert.equal(normalizeAngle(Math.PI*1.5),-Math.PI/2);
  assert.equal(normalizeAngle(-Math.PI*1.5),Math.PI/2);
  assert.equal(normalizeAngle(-Math.PI*4),0);
});

test('missing or invalid saved angles restore the default offset',()=>{
  for(const value of [undefined,null,'90',NaN,Infinity,-Infinity])assert.equal(normalizeAngle(value),0);
});
