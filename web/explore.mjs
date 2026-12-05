import {shifted} from './model.mjs';

// All times are milliseconds relative to the edition reference. The two
// score windows stay fixed as the listener changes the displayed excerpt.
export const windows={
  merger:{label:'Merger · 170 ms',start:-105,end:65},
  score:{label:'Merger score · 170 ms',start:-150,end:20},
  earlier:{label:'Earlier · 170 ms',start:-480,end:-310},
  detail:{label:'Around the merger · 280 ms',start:-230,end:50},
  second:{label:'Full second',start:null,end:null}
};
export const channels={mix:'Both together',han:'Hanford only',liv:'Livingston only',stereo:'Separate ears'};
const defaults={view:'merger',shift:7,invert:true,channel:'mix',speed:1,repeats:3};
export const presets={
  merger:defaults,
  earlier:{...defaults,view:'earlier'},
  second:{...defaults,view:'second',channel:'stereo',repeats:1},
  match:{...defaults,shift:0,invert:false}
};
export const speeds=[.5,1,2,4];
export function readState(hash){
  const key=hash.replace(/^#/,'');
  if(Object.hasOwn(presets,key))return {...presets[key]};
  const p=new URLSearchParams(key), state={...defaults};
  if(Object.hasOwn(windows,p.get('view')))state.view=p.get('view');
  if(Object.hasOwn(channels,p.get('channel')))state.channel=p.get('channel');
  if(speeds.includes(+p.get('speed')))state.speed=+p.get('speed');
  if(['1','3'].includes(p.get('repeats')))state.repeats=+p.get('repeats');
  if(['true','false'].includes(p.get('invert')))state.invert=p.get('invert')==='true';
  const shift=Number(p.get('shift'));
  if(p.get('shift')?.trim()&&Math.abs(shift)<=12&&Number.isInteger(shift*4))state.shift=shift;
  return state;
}
export function writeState(state){
  const key=Object.keys(presets).find(k=>Object.keys(defaults).every(f=>state[f]===presets[k][f]));
  return '#'+(key||new URLSearchParams(state));
}
export function interval(data,view){
  const {start,end}=windows[view],h=data.traces[0],rate=data.rate;
  const index=t=>Math.ceil((t/1000-h.startOffset)*rate);
  const first=start===null?0:index(start), last=end===null?h.trace.length:index(end);
  return {first,last,start:(h.startOffset+first/rate)*1000,end:(h.startOffset+last/rate)*1000};
}
export function signals(data,state){
  const [han,liv]=data.traces, delay=state.shift*data.rate/1000;
  const h=han.trace,l=h.map((_,i)=>shifted(liv.trace,i,delay,state.invert?-1:1));
  const mix=state.channel==='han'?h:state.channel==='liv'?l:h.map((v,i)=>l[i]==null?null:(v+l[i])/2);
  return {h,l,mix};
}

// Short, tapered Fourier windows. Use the surrounding recording at the
// crop boundaries. Blank columns have no complete window in the recording.
export const bands=Array.from({length:64},(_,i)=>35+5*i);
let kernel;
function weights(rate){
  if(kernel?.rate===rate)return kernel;
  const half=Math.round(.024*rate);
  const rows=bands.map(hz=>{
    const re=[],im=[];
    for(let i=-half;i<=half;i++){
      const taper=(1+Math.cos(Math.PI*i/half))/half;
      const phase=2*Math.PI*hz*i/rate;
      re.push(taper*Math.cos(phase));im.push(taper*Math.sin(phase));
    }
    return {re,im};
  });
  return kernel={rate,half,rows};
}
export function spectrum(trace,rate,range){
  const {half,rows}=weights(rate),steps=Math.ceil((range.last-range.first)/(rate*.002));
  return Array.from({length:steps},(_,i)=>{
    const center=range.first+Math.floor((i+.5)*(range.last-range.first)/steps);
    const first=center-half;
    if(first<0||center+half>=trace.length||trace[first]==null||trace[center+half]==null)return null;
    return rows.map(({re,im})=>{
      let a=0,b=0;
      for(let j=0;j<re.length;j++){const v=trace[first+j];a+=v*re[j];b+=v*im[j];}
      return Math.hypot(a,b);
    });
  });
}
export function audioSamples(traces,state,range,rate,outRate,gain){
  const duration=(range.last-range.first)/rate/state.speed;
  const n=Math.round(duration*outRate),gap=Math.round(.23*outRate),stride=n+gap;
  const samples=(state.channel==='stereo'?[traces.h,traces.l]:[traces.mix]).map(trace=>{
    const out=new Float32Array(stride*state.repeats-gap);
    for(let j=0;j<n;j++){
      const pos=range.first+j*rate*state.speed/outRate;
      const i=Math.floor(pos),f=pos-i;
      const a=trace[i]??0,b=i+1<range.last?(trace[i+1]??0):a;
      const fade=Math.min(1,j/(outRate*.004),(n-1-j)/(outRate*.004));
      const value=gain*fade*((1-f)*a+f*b);
      for(let k=0;k<state.repeats;k++)out[k*stride+j]=value;
    }
    return out;
  });
  return {samples,stride,n};
}
