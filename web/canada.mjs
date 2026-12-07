const byId=id=>document.getElementById(id);
const views={
  observed:['Solid teal · Hanford recording','The waves bunch together toward the right. Which of those wiggles could a black hole collision explain?'],
  both:['Solid teal · Hanford     Dashed orange · Simulation','The model follows several of the largest peaks and troughs near the right. Try subtracting it.'],
  residual:['Purple · What remains after subtraction','The largest swings shrink. Compare this with the recording on the same scale.']
};
async function load(){
  const response=await fetch('./data/figure-one.json');
  if(!response.ok)throw Error('Missing figure');
  const data=await response.json();
  const curves=['observed','waveform','residual'];
  for(const id of curves){
    const {samples,start,rate}=data[id];
    byId(id).setAttribute('d',samples.map((v,i)=>
      (i?'L':'M')+((start+i/rate-.25)*4000).toFixed(2)+' '+(150-v*100).toFixed(2)).join(' '));
  }
  const buttons=document.querySelectorAll('[data-trace]');
  function show(view){
    for(const id of curves)byId(id).style.display=(view===id||view==='both'&&id!=='residual')?'':'none';
    for(const b of buttons)b.setAttribute('aria-pressed',String(view===b.dataset.trace));
    [byId('model-key').textContent,byId('model-result').textContent]=views[view];
  }
  for(const b of buttons)b.onclick=()=>show(b.dataset.trace);
  show('observed');
  byId('model-controls').hidden=false;
}
load().catch(()=>{
  const box=byId('model-controls');
  box.textContent='The curves could not load. Open the original figure in the source notes below.';
  box.hidden=false;
});
