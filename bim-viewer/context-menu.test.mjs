import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {sectionAround,validateSection,clippingPlanes} from './src/viewer/view-state.js';
import {isClickGesture} from './src/viewer/picking.js';
const box=(a,b)=>new Box3(new Vector3(...a),new Vector3(...b));
test('section box retains selected geometry including reversed project Y',()=>{
 const world=box([-10,-20,-30],[30,40,50]),selected=box([2,3,4],[7,9,12]);
 const state=sectionAround(world,selected,'box');assert.ok(validateSection(state));
 const planes=clippingPlanes(world,state);assert.equal(planes.length,6);
 for(const x of [2,7])for(const y of [3,9])for(const z of [4,12])assert.ok(planes.every(p=>p.distanceToPoint(new Vector3(x,y,z))>=0));
 assert.ok(planes.some(p=>p.distanceToPoint(new Vector3(29,39,49))<0));
});
test('plane crosses selected center and flat geometry stays valid',()=>{
 const world=box([0,0,0],[10,20,10]),selected=box([2,4,2],[6,8,6]);
 const state=sectionAround(world,selected,'plane');assert.ok(validateSection(state));
 assert.ok(Math.abs(clippingPlanes(world,state)[0].distanceToPoint(new Vector3(4,6,4)))<1e-9);
 assert.ok(validateSection(sectionAround(box([0,0,0],[10,0,10]),box([2,0,2],[6,0,6]),'box')));
});
test('context click tolerance rejects drag even after returning to start',()=>{
 assert.ok(isClickGesture([10,10],[11,11],2,0));
 assert.equal(isClickGesture([10,10],[10,10],20,0),false);
 assert.equal(isClickGesture(null,[10,10],0,0),false);
});
