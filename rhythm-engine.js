"use strict";
function buildRhythm({end,ppq,bpm,beats,denominator,notes=[],style="rock",complexity=.6,variation=.7,human=.3,fills="auto",density=2,startBar=1,stopBar=Infinity,fillBars=[],timeline=null}){
 const bar=beats*4/denominator*ppq,count=Math.ceil(end/bar), compound=denominator===8&&beats%3===0, pulse=compound?ppq*1.5:ppq*4/denominator, pulses=Math.round(bar/pulse), stats=Array.from({length:count},()=>({n:0,v:0}));
 for(const x of notes){const i=Math.floor(x.t/bar);if(stats[i]){stats[i].n++;stats[i].v+=x.v||70}}
 const max=Math.max(1,...stats.map(x=>x.n)), energy=stats.map(x=>.65*x.n/max+.35*(x.n?x.v/x.n/127:0)), out=[];
 let seed=1234567;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const hit=(t,p,v,d=65)=>{const j=(rnd()-.5)*2*human*20*bpm*ppq/60000;t=Math.max((startBar-1)*bar,Math.min(end-1,stopBar===Infinity?end-1:(stopBar-1)*bar-1,Math.round(t+j)));out.push({t,p,d:Math.min(d,end-t),v:Math.max(1,Math.min(127,Math.round(v+(rnd()-.5)*24*human)))})};
 for(let b=0;b<count;b++){if(b+1<startBar||b+1>=stopBar)continue;const state=timelineState(timeline,b+1,0,true,false);if(!state.enabled)continue;const base=b*bar, progress=b/Math.max(1,count-1), e=notes.length?energy[b]:.45+.3*Math.sin(Math.PI*progress), next=energy[b+1]??e, boundary=b>0&&Math.abs(e-energy[b-1])>.22, intro=progress<.08,outro=progress>.92, intensity=Math.max(.18,Math.min(1,.35+.45*e+.18*Math.sin(Math.PI*progress)-(intro||outro?.15:0))), change=b%4===3||boundary, fill=state.fill||fillBars.includes(b+1)||(!fillBars.length&&b<count-1&&fills!=="off"&&(fills==="frequent"?b%4===3:b%8===7||Math.abs(next-e)>.28&&b%2===1)&&(!notes.length||e<.8)), variant=state.pattern==="MainB"||state.pattern==="MainC"||change&&rnd()<variation, swing=style==="jazz", electronic=style==="electronic", soft=["ambient","piano","chamber","orchestral","folk"].includes(style), hat=swing?51:42, v=(55+intensity*42)*state.gain*(state.pattern==="MainC"?1.15:state.pattern==="MainD"?.75:1);
 if((boundary&&e>energy[b-1]||b%8===0&&b>0)&&!soft)hit(base,49,v+12,ppq/2);
 for(let k=0;k<pulses;k++){const t=base+k*pulse,last=k===pulses-1;if(fill&&last){const steps=complexity>.45?4:2;for(let j=0;j<steps;j++)hit(t+j*pulse/steps,[38,47,45,41][Math.floor(j*4/steps)],v-5+j*5);continue}
 if(k===0||electronic||!soft&&k%2===0||variant&&k===pulses-1)hit(t,36,v+5);
 if(!electronic&&k%2===1||electronic&&k%2===1)hit(t,soft?37:38,v);
 hit(t,hat,v-20);if(!soft||intensity>.5)hit(t+pulse*(swing?2/3:.5),variant&&last?46:hat,v-30);
 if(complexity>.35&&density>=2&&variant&&!soft&&k%2===0)hit(t+pulse*.75,36,v-14);
 if(complexity>.7&&intensity>.55&&!soft&&rnd()<variation*.5)hit(t+pulse*.25,38,v-38);
 }if(b===count-1)hit(base,49,v,Math.min(ppq,end-base));
 }return out.sort((a,b)=>a.t-b.t)
}
