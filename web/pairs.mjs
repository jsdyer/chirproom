// Milliseconds from the corresponding display clocks. Each foil uses the same detector.
export const trials = [
  {event:'GW150914', site:'H1', comparison:-480},
  {event:'GW150914', site:'L1', comparison:-620},
  {event:'GW170814', site:'L1', comparison:-480},
  {event:'GW170814', site:'H1', comparison:-570},
  {event:'GW150914', site:'H1', model:true}
];

function clip(values, start, length) {
  const x=values.slice(start,start+length);
  if(start<0 || x.length!==length || !x.every(Number.isFinite))throw Error('Invalid audio segment');
  const rms=Math.sqrt(x.reduce((n,v)=>n+v*v,0)/length);
  if(!rms)throw Error('Empty segment');
  return x.map(v=>v/rms);
}

export function makePair(task,data,swap) {
  let observed,other,rate;
  if(task.model) {
    rate=data.observed.rate;
    if(rate!==data.waveform.rate)throw Error('Mismatched sample rates');
    const n=Math.min(data.observed.samples.length,data.waveform.samples.length);
    observed=clip(data.observed.samples,0,n);
    other=clip(data.waveform.samples,0,n);
  } else {
    const row=data.traces.find(t=>t.site===task.site);
    rate=data.rate;
    const cut=ms=>clip(row.trace,Math.ceil((ms/1000-row.startOffset)*rate),Math.round(.17*rate));
    observed=cut(-105);
    other=cut(task.comparison);
  }
  // Equal RMS for the input signals, then common headroom before interpolation and fades.
  const peak=Math.max(...observed.map(Math.abs),...other.map(Math.abs));
  return {...task, rate, clips:swap?[other,observed]:[observed,other], target:swap?1:0, gain:.46/peak};
}

export function game(archives, tasks=trials, random=Math.random) {
  const pairs=tasks.map(t=>makePair(t,archives[t.model?'figure':t.event],random()<.5));
  const answers=[];
  return {
    pairs,
    get score(){return answers.filter(Boolean).length},
    choose(round,guess) {
      if(!pairs[round] || answers.length!==round || ![0,1].includes(guess))return false;
      answers.push(pairs[round].target===guess);
      return true;
    }
  };
}
