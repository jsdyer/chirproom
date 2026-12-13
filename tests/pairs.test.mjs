import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trials,game,makePair} from '../web/pairs.mjs';
import {audioSamples} from '../web/explore.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../web/data/'+f+'.json',import.meta.url)));
const archives={GW150914:read('edition'),GW170814:read('GW170814'),figure:read('figure-one')};

test('A/B swap is independent of content, gain and duration',()=>{
  const a=game(archives,trials,()=>.8),b=game(archives,trials,()=>.2);
  for(const [i,pair] of a.pairs.entries()){
    assert.equal(pair.target,0);
    assert.equal(b.pairs[i].target,1);
    assert.deepEqual(pair.clips,[...b.pairs[i].clips].reverse());
    assert.notDeepEqual(...pair.clips);
    assert.equal(pair.clips[0].length,pair.clips[1].length);
    for(const mix of pair.clips){
      assert.ok(Math.abs(mix.reduce((s,x)=>s+x*x,0)/mix.length-1)<1e-6);
      const {samples}=audioSamples({mix},{speed:2,repeats:3},{first:0,last:mix.length},pair.rate,44100,pair.gain);
      assert.ok(samples[0].every(v=>Number.isFinite(v)&&Math.abs(v)<.47));
      assert.ok(samples[0].some(v=>v>.1));
    }
  }
});

test('target samples match the actual detector data and figure samples',()=>{
  for(const pair of game(archives).pairs){
    const real=pair.clips[pair.target];
    const trace=pair.model?archives.figure.observed:archives[pair.event].traces.find(t=>t.site===pair.site);
    const start=pair.model?0:Math.ceil((-.105-trace.startOffset)*pair.rate);
    const input=pair.model?trace.samples:trace.trace;
    assert.ok(Math.abs(real[32]*input[start+10]-real[10]*input[start+32])<1e-8);
  }
});

test('score cannot be inflated, extra comparisons work, invalid crops fail closed',()=>{
  const extra={event:'GW150914',site:'L1',comparison:-397};
  const t=game(archives,[...trials,extra],()=>.8);
  assert.equal(t.pairs.length,trials.length+1);
  assert.equal(t.choose(1,0),false);
  assert.equal(t.choose(0,-1),false);
  assert.equal(t.choose(0,0),true);
  assert.equal(t.choose(0,0),false);
  assert.equal(t.choose(1,1),true);
  assert.equal(t.score,1);
  assert.throws(()=>makePair({...extra,comparison:-9999},archives.GW150914,false));
});
