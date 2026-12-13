import {el,fmt,options,source,table,start} from './ui.mjs';
import {windowScore} from './model.mjs';
import {windows,channels,presets,speeds,readState,writeState,interval,signals,spectrum,bands,audioSamples} from './explore.mjs';
import {plot,marker,fraction} from './plot.mjs?v=2';

start(data=>{
  const [han,liv]=data.traces,rate=data.rate;
  const peak=Math.max(...han.trace.map(Math.abs),...liv.trace.map(Math.abs));
  source('hraw',han.source);source('lraw',liv.source);
  const state=readState(location.hash);
  const select=(key,values)=>options(key,values,null);
  select('zoom',Object.entries(windows).map(([key,w])=>[key,w.label]));
  select('channel',Object.entries(channels));
  select('speed',speeds.map(s=>[s,s+'×']));
  select('repeats',[[1,'Once'],[3,'3 times']]);
  const fields={zoom:'view',channel:'channel',speed:'speed',repeats:'repeats',shift:'shift',invert:'invert'};
  const canvas=el('plot'),cursor=el('cursor'),slider=el('inspect');
  const scores=(shift,sign)=>[
    windowScore(han,liv,rate,shift,sign,-.15,.02),
    windowScore(han,liv,rate,shift,sign,-.48,-.31)
  ];
  const unadjusted=scores(0,1),published=scores(7,-1);
  const signed=n=>(n>0?'+':'')+fmt(n,3);
  let range,traces,columns,context,player,frame,ticket=0;
  const redraw=()=>{
    plot(canvas,range,columns,traces,peak);
    if(!player)inspect();
  };
  function inspect(){
    const i=Number(slider.value),row=columns[i],part=(i+.5)/columns.length;
    const time=fmt(range.start+(range.end-range.start)*part,0)+' ms';
    const detail=row?'Strongest band near '+bands[row.indexOf(Math.max(...row))]+' Hz':'Too close to the edge for a full pitch estimate';
    const message=time+' · '+detail;
    el('reading').textContent=message;
    for(const b of document.querySelectorAll('[data-ms]'))b.setAttribute('aria-pressed',Math.abs(Number(b.dataset.ms)-range.start-part*(range.end-range.start))<1);
    slider.setAttribute('aria-valuetext',message);
    marker(canvas,cursor,part);
  }
  function compare(){
    const current=scores(state.shift,state.invert?-1:1);
    table('scorecard',['Alignment','Merger (−150 to +20 ms)','Earlier (−480 to −310 ms)'],
      [['Unadjusted',...unadjusted],['Published (+7 ms, flipped)',...published],['Your settings',...current]]
        .map(([label,a,b])=>[label,signed(a),signed(b)]));
    el('meters').replaceChildren(...current.map((value,i)=>{
      const row=document.createElement('div'),name=document.createElement('strong'),bar=document.createElement('span');
      const fill=document.createElement('i'),number=document.createElement('b');
      name.textContent=i?'Earlier':'Merger';number.textContent=signed(value);
      fill.style.left=(50+Math.min(0,value)*50)+'%';fill.style.width=Math.abs(value)*50+'%';
      bar.append(fill);bar.setAttribute('aria-hidden','true');row.append(name,bar,number);
      return row;
    }));
    let tip='Try a different shift or flip the orange line.';
    if(current[0]>.5)tip='The two lines often move together near the merger.';
    if(current[0]<-.45)tip='Many peaks meet troughs. Try flipping the orange line.';
    if(state.shift===7&&state.invert)tip='With the published adjustment the waves move together much more near the merger than earlier.';
    el('result').textContent='Merger correlation '+signed(current[0])+'. '+tip;
  }
  function describe(){
    const key=writeState(state);
    for(const b of document.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',key==='#'+b.dataset.preset);
    const earlier=state.view==='earlier',full=state.view==='second';
    el('title').textContent=key==='#match'?'Can you beat the starting score?':earlier?'What did the detectors hear earlier?':full?'Where is the chirp in one second?':'Listen for a rising note';
    el('prompt').textContent=key==='#match'
      ?'Start with no timing adjustment. Below the graph, slide Livingston and flip its wave. Can you get the merger score above +0.5?'
      :earlier?'This slice ends 310 milliseconds before the time reference. Play it, then choose Hear the chirp to compare two equally short clips.'
      :full?'Look about three quarters of the way across. A bright streak climbs as the black holes spiral together. Select a point to inspect its pitch.'
      :'Press Play and follow the bright streak as it curves upward on the right. The chirp lasts a fraction of a second. Try 2× if the low notes are hard to hear.';
    const channelNote=state.channel==='stereo'?'Headphones put Hanford on the left and Livingston on the right. ':state.channel==='mix'?'You hear the average of both traces. ':'You hear one detector. ';
    el('audioHint').textContent=channelNote+(state.speed===1?'Original timing and pitch.':state.speed+'× changes playback speed and pitch. The chart keeps the original scale.');
    const target=state.channel==='han'?'Hanford':state.channel==='liv'?'Livingston':'the average of both detectors';
    const adjustment=state.shift===0?'no time shift':'a shift of '+Math.abs(state.shift)+' ms '+(state.shift>0?'later':'earlier');
    el('caption').textContent='The map shows '+target+'. Brighter bands are stronger. The lines show both detectors in units of their usual noise. Livingston is shown with '+adjustment+(state.invert?' and its sign is flipped.':' and keeps its original sign.');
    canvas.setAttribute('aria-label','Frequency map of '+target+' and both waveforms, '+windows[state.view].label+'. '+(earlier?'Compare the scattered patches with the merger.':'Inspect the bands to follow the changing pitch.'));
    el('jump').hidden=key!=='#match';
    el('moments').hidden=state.view!=='merger';
    el('permalink').href=key;el('copied').textContent='';
    el('shiftLabel').textContent=Math.abs(state.shift)+' ms'+(state.shift>0?' later':state.shift<0?' earlier':'');
  }
  function update(save=true,resetCursor=false){
    stop();
    for(const [id,key] of Object.entries(fields)){
      if(key==='invert')el(id).checked=state[key];else el(id).value=state[key];
    }
    if(save&&location.hash!==writeState(state))history.replaceState(null,'',writeState(state));
    range=interval(data,state.view);
    traces=signals(data,state);
    columns=spectrum(traces.mix,rate,range);
    slider.max=columns.length-1;
    if(resetCursor)slider.value=Math.round(slider.max*(state.view==='second' ? .76 : .6));
    describe();compare();redraw();
  }
  function stop(){
    ticket++;
    cancelAnimationFrame(frame);
    if(player){player.stop();player=null;}
    el('stop').disabled=true;el('audioStatus').textContent='';
    if(columns)inspect();
  }
  document.addEventListener('play-second-event',stop);
  el('listen').onclick=async()=>{
    document.dispatchEvent(new Event('play-first-event'));
    stop();
    const token=ticket;
    try{
      context??=new AudioContext();await context.resume();
      if(ticket!==token)return;
      const {samples,stride,n}=audioSamples(traces,state,range,rate,context.sampleRate,.8/peak);
      const buf=context.createBuffer(samples.length,samples[0].length,context.sampleRate);
      samples.forEach((values,i)=>buf.copyToChannel(values,i));
      const node=context.createBufferSource();node.buffer=buf;node.connect(context.destination);
      node.onended=()=>{
        node.disconnect();
        if(player!==node)return;
        player=null;cancelAnimationFrame(frame);inspect();
        el('stop').disabled=true;el('audioStatus').textContent='Playback complete';
      };
      const t0=context.currentTime;
      node.start(t0);player=node;el('stop').disabled=false;
      el('audioStatus').textContent='Playing '+windows[state.view].label+' at '+state.speed+'×';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const move=()=>{
          const i=(context.currentTime-t0)*context.sampleRate%stride;
          marker(canvas,cursor,i<n?i/n:null);frame=requestAnimationFrame(move);
        };
        move();
      }
    }catch{stop();el('audioStatus').textContent='Playback is unavailable here. You can still explore the pitch map.';}
  };
  el('jump').onclick=()=>el('tune-title').focus();
  el('return').onclick=()=>{el('listen').focus();el('listen').scrollIntoView({block:'start'});el('listen').click();};
  el('stop').onclick=stop;
  el('align').onclick=()=>{Object.assign(state,{shift:7,invert:true});update();};
  el('reset').onclick=()=>{Object.assign(state,{shift:0,invert:false});update();};
  for(const [id,key] of Object.entries(fields))el(id).oninput=()=>{
    const input=el(id);
    state[key]=key==='invert'?input.checked:typeof state[key]==='number'?Number(input.value):input.value;
    update(true,key==='view');
  };
  for(const b of document.querySelectorAll('[data-preset]'))b.onclick=()=>{
    Object.assign(state,presets[b.dataset.preset]);update(true,true);
  };
  for(const b of document.querySelectorAll('[data-ms]'))b.onclick=()=>{
    stop();
    slider.value=Math.round((Number(b.dataset.ms)-range.start)/(range.end-range.start)*columns.length-.5);
    inspect();
  };
  slider.oninput=()=>{stop();inspect();};
  canvas.onclick=e=>{stop();slider.value=Math.round(fraction(canvas,e.clientX)*slider.max);inspect();};
  window.addEventListener('hashchange',()=>{
    if(location.hash==='#challenge'||location.hash==='#canada'||location.hash==='#main'||location.hash==='#three-sites'){stop();return;}
    Object.assign(state,readState(location.hash));update(false,true);
    if(location.hash==="#merger")el("presets").scrollIntoView();
  });
  el('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(el('permalink').href);el('copied').textContent='Link copied';}
    catch{el('copied').textContent='Copy the address from “Link to these settings”.';}
  };
  el('explorer').hidden=false;
  update(false,true);new ResizeObserver(redraw).observe(canvas);
  if(["#three-sites","#canada"].includes(location.hash))el(location.hash.slice(1)).scrollIntoView();
});
