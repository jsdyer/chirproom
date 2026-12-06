import {el,table} from './ui.mjs';
import {interval,spectrum,bands,audioSamples} from './explore.mjs';
import {plot,marker,fraction} from './plot.mjs?v=2';

// Published 90% credible areas from the LIGO summary, figure 3.
function areas(){
  const [two,three]=el('sky-fit').value==='rapid'?[1160,100]:[700,60];
  el('two-area').textContent=two.toLocaleString('en-CA')+' square degrees';
  el('three-area').textContent=three+' square degrees';
  el('small-area').style.width=100*three/two+'%';
  el('area-result').textContent='Adding Virgo reduced the area to about '+Math.round(100*three/two)+'% of the two-detector estimate.';
}
el('sky-fit').onchange=areas;
areas();

async function start(){
  const response=await fetch('./data/GW170814.json');
  if(!response.ok)throw Error('Missing recordings');
  const data=await response.json(), rate=data.rate;
  const sites={H1:'Hanford',L1:'Livingston',V1:'Virgo'};
  const peak=Math.max(...data.traces.map(t=>Math.max(...t.trace.map(Math.abs))));
  const canvas=el('three-plot'), cursor=el('three-cursor'), slider=el('three-inspect');
  let range, maps, selected, context, player, frame, generation=0;
  for(const t of data.traces){
    const a=document.createElement('a');
    a.href=t.source;
    a.textContent=sites[t.site]+' original strain';
    el('three-sources').append(a);
  }
  function inspect(){
    const i=slider.valueAsNumber, part=(i+.5)/maps[0].length;
    marker(canvas,cursor,part);
    const time=Math.round(range.start+part*(range.end-range.start))+' ms from the shared reference';
    el('three-time').textContent=time;
    slider.setAttribute('aria-valuetext',time);
    table('three-readings',['Detector','Strongest band'],maps.map((columns,j)=>{
      const row=columns[i];
      return [sites[data.traces[j].site],row?bands[row.indexOf(Math.max(...row))]+' Hz':'Outside a complete window'];
    }));
  }
  function stop(){
    generation++;
    cancelAnimationFrame(frame);
    if(player){player.stop();player=null;}
    el('three-stop').disabled=true;
    el('three-status').textContent='';
    if(maps)inspect();
  }
  function draw(){
    const t=data.traces[selected];
    plot(canvas,range,maps[selected],{h:t.trace},peak);
    el('three-name').textContent=sites[t.site]+' · Pitch over time';
    canvas.setAttribute('aria-label',sites[t.site]+' pitch map and filtered wave');
    if(!player)inspect();
  }
  function choose(){
    stop();
    selected=data.traces.findIndex(t=>t.site===el('site').value);
    draw();
  }
  function windowChanged(){
    stop();
    const view=el('three-window').value;
    range=interval(data,view);
    maps=data.traces.map(t=>spectrum(t.trace,rate,range));
    slider.max=maps[0].length-1;
    slider.value=Math.round(slider.max*(view==='second' ? .77 : view==='merger' ? .73 : .5));
    choose();
  }
  slider.oninput=()=>{stop();inspect();};
  canvas.onclick=e=>{slider.value=Math.round(fraction(canvas,e.clientX)*slider.max);stop();};
  el('site').onchange=choose;
  el('three-window').onchange=windowChanged;
  el('three-speed').onchange=stop;
  el('three-stop').onclick=stop;
  document.addEventListener('play-first-event',stop);
  window.addEventListener('pagehide',stop);
  el('three-play').onclick=async()=>{
    document.dispatchEvent(new Event('play-second-event'));
    stop();
    const token=generation;
    try{
      context??=new AudioContext();
      await context.resume();
      if(token!==generation)return;
      const state={channel:'mix',speed:+el('three-speed').value,repeats:3};
      const {samples,n,stride}=audioSamples({mix:data.traces[selected].trace},state,range,rate,context.sampleRate,.8/peak);
      const buffer=context.createBuffer(1,samples[0].length,context.sampleRate);
      buffer.copyToChannel(samples[0],0);
      const node=context.createBufferSource();
      node.buffer=buffer;
      node.connect(context.destination);
      node.onended=()=>{
        node.disconnect();
        if(player!==node)return;
        player=null;
        stop();
        el('three-status').textContent='Playback complete';
      };
      const start=context.currentTime;
      node.start(start);
      player=node;
      el('three-stop').disabled=false;
      el('three-status').textContent='Playing '+sites[data.traces[selected].site]+' at '+state.speed+'×';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const move=()=>{
          const i=(context.currentTime-start)*context.sampleRate%stride;
          marker(canvas,cursor,i<n?i/n:null);
          frame=requestAnimationFrame(move);
        };
        move();
      }
    }catch{
      stop();
      el('three-status').textContent='Audio is unavailable here. You can still compare the plots.';
    }
  };
  el('three-loading').hidden=true;
  el('three-lab').hidden=false;
  windowChanged();
  new ResizeObserver(draw).observe(canvas);
  if(location.hash==='#three-sites')el('three-sites').scrollIntoView();
}
start().catch(()=>{
  el('three-lab').hidden=true;
  el('three-loading').hidden=false;
  el('three-loading').textContent='The three recordings could not load. The sky estimates and original sources are still available.';
});
