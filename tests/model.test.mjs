import assert from 'node:assert/strict';
import test from 'node:test';
import {shifted,correlation} from '../web/model.mjs';
test('positive shifts delay Livingston with fractional interpolation',()=>{
  assert.equal(shifted([1,3,5,7],2,.5,-1),-4);
  assert.equal(shifted([1,3,5],0,1,1),null);
  assert.equal(correlation([1,3,2],[2,6,4]),1);assert.equal(correlation([1,1],[2,3]),null);
});

import {readFileSync} from 'node:fs';
import {windowScore} from '../web/model.mjs';
import {readState,writeState,presets,interval,signals,spectrum,bands,audioSamples} from '../web/explore.mjs';
const data=JSON.parse(readFileSync(new URL('../web/data/edition.json',import.meta.url)));

test('all experiments and custom settings round trip, rejecting invalid values',()=>{
  for(const [key,state] of Object.entries(presets)){
    assert.deepEqual(readState('#'+key),state);
    assert.equal(writeState(state),'#'+key);
  }
  const state={...presets.earlier,shift:-2.25,channel:'han',speed:.5,invert:false,repeats:1};
  assert.deepEqual(readState(writeState(state)),state);
  assert.deepEqual(readState('#view=constructor&shift=20&channel=__proto__&speed=0&invert=maybe&repeats=500'),presets.merger);
});
test('the actual listening window includes the late chirp and the original correlation interval stays selectable',()=>{
  const range=interval(data,'merger'),earlier=interval(data,'earlier'),score=interval(data,'score');
  assert.ok(Math.abs(range.start+105)<.25 && Math.abs(range.end-65)<.25);
  assert.ok(Math.abs(range.last-range.first-(earlier.last-earlier.first))<=1);
  assert.ok(Math.abs(score.start+150)<.25 && Math.abs(score.end-20)<.25);
  assert.equal(windowScore(...data.traces,data.rate,7,-1,-.15,.02).toFixed(3),'0.589');
  assert.equal(windowScore(...data.traces,data.rate,7,-1,-.48,-.31).toFixed(3),'-0.050');
});
test('short Fourier windows recover a known tone and leave unsupported edges blank',()=>{
  const rate=4096,trace=Array.from({length:rate},(_,i)=>2*Math.sin(2*Math.PI*150*i/rate));
  const rows=spectrum(trace,rate,{first:0,last:trace.length});
  assert.equal(rows[0],null);assert.equal(rows.at(-1),null);
  const row=rows[200],peak=Math.max(...row);
  assert.equal(bands[row.indexOf(peak)],150);assert.ok(Math.abs(peak-2)<.01);
});
test('three selectable moments follow rising bands in the real filtered average',()=>{
  const range=interval(data,'merger'),{mix}=signals(data,presets.merger);
  const rows=spectrum(mix,data.rate,range);
  const peaks=[-40,12,34].map(ms=>{
    const row=rows[Math.round((ms-range.start)/(range.end-range.start)*rows.length-.5)];
    return bands[row.indexOf(Math.max(...row))];
  });
  assert.deepEqual(peaks,[45,90,235]);
});
test('audio honours selected channel, alignment, speed, repeats, silence and shared gain',()=>{
  const state={...presets.second,shift:0,invert:true},s=signals(data,state);
  const range=interval(data,'second');
  const stereo=audioSamples(s,state,range,data.rate,48000,.05);
  assert.equal(stereo.samples.length,2);assert.equal(stereo.samples[0].length,48000);
  const fast=audioSamples(s,{...state,channel:'mix',speed:2,repeats:3},range,data.rate,48000,.05);
  assert.equal(fast.n,24000);assert.equal(fast.samples.length,1);
  assert.equal(fast.samples[0].length,2*fast.stride+fast.n);
  assert.equal(fast.samples[0][1000],fast.samples[0][1000+fast.stride]);
  assert.equal(fast.samples[0][fast.n+20],0);
  assert.ok(Math.abs(fast.samples[0][1000]-(stereo.samples[0][2000]+stereo.samples[1][2000])/2)<1e-6);
  for(const channel of ['han','liv']){
    const single=signals(data,{...state,channel});
    assert.equal(single.mix,channel==='han'?single.h:single.l);
  }
});
