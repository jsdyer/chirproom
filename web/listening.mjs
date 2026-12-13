import {game} from './pairs.mjs';
import {audioSamples} from './explore.mjs';
import {el} from './ui.mjs';

const buttons=[...document.querySelectorAll('[data-clip]')];
const choices=[...document.querySelectorAll('[data-answer]')];
const letters=['A','B'];
const sourceNames=['edition','GW170814','figure-one'];
const status=el('pair-status');
let session,archives,round,context,playing,generation=0,loading=false;

function stop(){
  generation++;
  if(playing){playing.stop();playing=null;}
  el('pair-stop').disabled=true;
  buttons.forEach(b=>b.removeAttribute('data-active'));
  status.textContent='';
}

async function play(index){
  stop();
  const start=generation;
  try{
    context??=new AudioContext();
    await context.resume();
    if(start!==generation)return;
    const {clips,rate,gain}=session.pairs[round];
    const mix=clips[index];
    const state={speed:+el('pair-speed').value,channel:'mix',repeats:3};
    const [samples]=audioSamples({mix},state,{first:0,last:mix.length},rate,context.sampleRate,gain).samples;
    const buffer=context.createBuffer(1,samples.length,context.sampleRate);
    buffer.copyToChannel(samples,0);
    const node=context.createBufferSource();
    node.buffer=buffer;
    node.connect(context.destination);
    node.onended=()=>{
      node.disconnect();
      if(generation!==start)return;
      playing=null;
      stop();
      status.textContent='Clip '+letters[index]+' finished';
    };
    node.start();playing=node;
    el('pair-stop').disabled=false;
    buttons[index].dataset.active='true';
    status.textContent='Playing '+letters[index]+' three times';
  }catch{stop();status.textContent='Audio unavailable. Use Show waveforms to compare the patterns.';}
}

function display(){
  stop();
  const pair=session.pairs[round];
  el('round').textContent='Round '+(round+1)+' of '+session.pairs.length+' · '+session.score+' correct';
  el('pair-question').textContent=pair.model?'Which clip came from the detector?':'Which clip contains the merger?';
  el('pair-hint').textContent=pair.model
    ? 'One is a published simulation. Listen for small, irregular wiggles around the main rise in the measured signal.'
    : 'Both are real recordings from the same detector. One comes from an earlier moment. Listen for a quick rise in pitch, like a bird calling.';
  choices.forEach(b=>{b.disabled=false;b.removeAttribute('aria-pressed');});
  el('verdict').textContent='';
  el('why').textContent='';
  el('after').hidden=true;el('pair-source').removeAttribute('href');
  el('pair-visual').open=false;
  pair.clips.forEach((values,j)=>{
    const steps=values.map((v,i)=>(i?'L':'M')+(600*i/(values.length-1)).toFixed(1)+' '+(68-124*pair.gain*v).toFixed(1));
    el('curve'+j).setAttribute('d',steps.join(''));
  });
}

function answer(guess){
  if(!session.choose(round,guess))return;
  stop();
  const pair=session.pairs[round],last=round===session.pairs.length-1;
  const winner=letters[pair.target],other=letters[1-pair.target];
  choices.forEach((b,i)=>{b.disabled=true;b.setAttribute('aria-pressed',String(i===guess));});
  const site=pair.site==='H1'?'Hanford':'Livingston';
  el('verdict').textContent=(guess===pair.target?'Correct! ':'It was '+winner+'. ')+
    winner+' is the '+site+' recording of '+pair.event+'. '+(last?'Final score '+session.score+' of '+session.pairs.length+'.':'');
  el('why').textContent=pair.model
    ? other+' is the simulation from Figure 1. Both have a rising pattern. The detector also picked up background noise, most obvious before the strongest swings.'
    : other+' starts '+Math.abs(pair.comparison)+' ms before the time reference. '+winner+' covers −105 to +65 ms. Look for closer peaks near the end as the orbit speeds up. Noise can mask that pattern, especially in the 2017 event.';
  el('round').textContent='Round '+(round+1)+' of '+session.pairs.length+' · '+session.score+' correct';
  el('pair-source').href=pair.model?'#canada':pair.event==='GW150914'?'#merger':'#three-sites';
  el('pair-source').textContent=pair.model?'Compare the published curves':'Inspect this event';
  el('after').hidden=false;
  el('pair-next').textContent=last?'Play again':'Next pair';
  el('pair-next').focus({preventScroll:true});
}

async function show(){
  stop();
  const active=location.hash==='#challenge';
  el('labs').hidden=active;
  el('challenge').hidden=!active;
  el('challenge-link').setAttribute('aria-current',active?'page':'false');
  if(!active){
    if(['#canada','#three-sites'].includes(location.hash))el(location.hash.slice(1)).scrollIntoView();
    return;
  }
  document.dispatchEvent(new Event('play-first-event'));
  document.dispatchEvent(new Event('play-second-event'));
  el('challenge').scrollIntoView();
  if(loading||session)return;
  loading=true;
  try{
    const [GW150914,GW170814,figure]=await Promise.all(sourceNames.map(async id=>{
      const r=await fetch('./data/'+id+'.json');
      if(!r.ok)throw Error();
      return r.json();
    }));
    archives={GW150914,GW170814,figure};
    session=game(archives);round=0;
    display();el('pair-body').hidden=false;el('pair-loading').hidden=true;
  }catch{el('pair-loading').textContent='A recording could not load. Reload to retry, or return to the explorer.';}
  finally{loading=false;}
}

buttons.forEach((b,i)=>b.onclick=()=>play(i));
choices.forEach((b,i)=>b.onclick=()=>answer(i));
el('pair-stop').onclick=stop;
el('pair-speed').onchange=stop;
el('pair-next').onclick=()=>{
  if(++round===session.pairs.length){session=game(archives);round=0;}
  display();el('pair-question').focus();
};
window.addEventListener('hashchange',show);
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
show();
