import {bands} from './explore.mjs';

const palette=[[13,32,52],[26,86,109],[34,154,152],[248,173,77],[255,250,190]];
function colour(value){
  const p=Math.min(3.9999,value/3*4),i=Math.floor(p);
  return 'rgb('+palette[i].map((v,k)=>Math.round(v+(p-i)*(palette[i+1][k]-v))).join(',')+')';
}
const left=46,right=13;
export const fraction=(canvas,clientX)=>Math.min(1,Math.max(0,(clientX-canvas.getBoundingClientRect().left-left)/(canvas.clientWidth-left-right)));
export function marker(canvas,bar,amount){
  bar.hidden=amount==null;
  if(amount!=null)bar.style.left=(left+amount*(canvas.clientWidth-left-right))+'px';
}
export function plot(canvas,range,columns,traces,peak){
  const width=canvas.clientWidth,height=336,dpr=window.devicePixelRatio||1;
  canvas.width=width*dpr;canvas.height=height*dpr;
  const ctx=canvas.getContext('2d'),w=width-left-right;
  ctx.scale(dpr,dpr);
  ctx.font='12px system-ui';
  const text=(value,x,y,align='right')=>{
    ctx.fillStyle='#294547';ctx.textAlign=align;ctx.fillText(value,x,y);
  };
  const line=(x,y,x2,y2)=>{
    ctx.strokeStyle='#c9d5d2';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
  };
  const top=10,mapHeight=158;
  ctx.fillStyle='#59626b';ctx.fillRect(left,top,w,mapHeight);
  columns.forEach((row,i)=>row?.forEach((v,k)=>{
    ctx.fillStyle=colour(v);
    ctx.fillRect(left+w*i/columns.length,top+mapHeight*(1-(k+1)/bands.length),w/columns.length+.65,mapHeight/bands.length+.65);
  }));
  for(const hz of [350,250,150,50])text(hz,left-8,top+mapHeight*(350-hz)/315+4);
  text('Hz',left-8,181);
  ctx.font='600 13px system-ui';
  text('Wave height',left,199,'left');
  ctx.font='12px system-ui';
  const y=v=>251-44*v/peak;
  for(const v of [-5,0,5]){text(v,left-8,y(v)+4);line(left,y(v),left+w,y(v));}
  for(const [trace,stroke] of [[traces.h,'#583450'],[traces.l,'#b35327']]){
    if(!trace)continue;
    ctx.beginPath();ctx.strokeStyle=stroke;ctx.lineWidth=1.25;
    for(let i=range.first;i<range.last;i++){
      if(trace[i]==null)continue;
      ctx.lineTo(left+w*(i-range.first)/(range.last-range.first),y(trace[i]));
    }
    ctx.stroke();
  }
  const steps=w<400?2:4;
  for(let i=0;i<=steps;i++){
    const ms=Math.round(range.start+(range.end-range.start)*i/steps);
    text(ms+' ms',left+i*w/steps,322,i===0?'left':i===steps?'right':'center');
  }
}
