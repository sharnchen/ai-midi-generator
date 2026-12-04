"use strict";
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const stylePrograms={"auto":[40,42,41,43,73,68,71,70,60,46,48,40,41,42,47,0],"orchestral":[40,42,41,43,73,68,71,70,60,46,48,40,41,42,47,0],"chamber":[40,42,41,43,73,68,71,70,0,46,40,41,42,43,0,0],"piano":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"pop":[0,33,25,27,4,89,48,80,26,28,4,50,81,38,9,0],"jazz":[65,32,0,26,56,66,57,11,4,71,67,24,0,32,11,0],"rock":[29,34,30,27,17,0,29,30,33,28,17,80,81,34,4,0],"electronic":[81,38,80,89,90,91,87,85,82,83,84,86,88,95,98,0],"ambient":[89,43,88,90,91,92,93,94,95,46,11,8,48,52,14,0],"folk":[24,32,25,40,73,22,105,45,46,21,71,68,42,24,11,0]};
const roles=["lead","counter","bass","pad","arp","rhythm"];
class AIServiceError extends Error {}
async function ask(key, model, prompt) {
    try {
        const response = await fetch("https://ai-midi-generator-api.liesharn.workers.dev/generate", {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({prompt})
        });
        if (!response.ok) throw Error("HTTP "+response.status);
        const result = await response.json();
        if (result.provider === "workers-ai") $("status").textContent += "\n已切換 Workers AI 備援";
        return JSON.parse(result.candidates[0].content.parts.filter(part=>!part.thought).map(part=>part.text).join(""));
    } catch (error) {
        throw new AIServiceError(error.message);
    }
}
const keys=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"], majorSF=[0,7,2,-3,4,-1,6,1,-4,3,-2,5], minorSF=[-3,4,-1,-6,1,-4,3,-2,-7,0,-5,2], meters=["2/4","3/4","4/4","5/4","6/8","7/8","9/8","12/8"];
function lock(plan,k,mode,meter){plan={...plan};if(k!=="auto")plan.root=keys.indexOf(k);if(mode!=="auto")plan.minor=mode==="minor";else plan.minor=plan.minor===true; if(meter!=="auto"){[plan.beats,plan.denominator]=meter.split("/").map(Number)}else if(!meters.includes(Number(plan.beats)+"/"+Number(plan.denominator))) {plan.beats=4;plan.denominator=4}return plan;}

function rhythmTiming(arr={}){if(arr.timelinePlan)return {startBar:1,stopBar:Infinity,fillBars:[]};const p=$("prompt").value;const num=x=>{if(/^\d+$/.test(x))return +x;const m={"零":0,"一":1,"二":2,"兩":2,"三":3,"四":4,"五":5,"六":6,"七":7,"八":8,"九":9};if(x.includes("十")){const [a,b]=x.split("十");return (a?m[a]:1)*10+(b?m[b]:0)}return m[x]};const re=/第?\s*([0-9一二兩三四五六七八九十]+)\s*小[節节]\s*(?:以[後后]|之[後后]|[後后]|開始|开始|起|才)*\s*(?:才)?\s*(?:加入|進入|进入|開始|开始|啟用|启用|停止|關閉|关闭|移除)\s*(?:鼓組|鼓组|鼓|節奏|节奏)/g;let start=Number(arr.drumStartBar)||1,stop=Number(arr.drumStopBar)||Infinity;for(const x of p.matchAll(re)){const n=num(x[1]);if(!n)continue;if(/停止|關閉|关闭|移除/.test(x[0]))stop=n;else start=n+(/以[後后]|之[後后]/.test(x[0])?1:0)}const fillBars=new Set();for(const match of p.matchAll(/(?:第\s*)?([0-9]+(?:\s*[,，、至到~～-]\s*[0-9]+)*)\s*(?:小[節节])?\s*(?:加上|加入|安排|使用)?\s*(?:鼓組|鼓组|鼓)?\s*(?:過門|过门|fill)/gi)){for(const part of match[1].split(/[,，、]/)){const range=part.trim().split(/[至到~～-]/).map(Number);if(range.length===2){for(let i=Math.max(1,range[0]);i<=Math.min(2000,range[1]);i++)fillBars.add(i)}else if(range[0]>0)fillBars.add(range[0])}}return {startBar:Math.max(1,Math.floor(start)),stopBar:Math.max(1,Math.floor(stop)),fillBars:[...fillBars]}}
function referenceArrange(plan,melody,n,end,ppq,canon,arr){const source=melody.reference?.length?melody.reference:[melody],length=Math.max(...source.map(x=>x.length)),all=source.flatMap(x=>x.notes),out=Array.from({length:n},()=>[]),pcs=x=>((x%12)+12)%12,scale=plan.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11],root=Number(plan.root)||0,step=ppq/2,prev=Array(n).fill(null),ranges=[[55,96],[55,88],[48,79],[36,72],[28,60],[60,96],[58,88],[50,88],[36,72],[46,77],[55,82],[40,72],[48,84],[48,84],[41,57],[0,127]];
const style=$("musicStyle").value, prompt=$("prompt").value, rhythm=arr.drums===true||/節奏|鼓|drum|beat|rhythm/i.test(prompt)||["rock","pop","electronic","jazz"].includes(style), drum=n>1&&$("rhythmMode").value!=="off"&&($("rhythmMode").value==="on"||rhythm), density=clamp(Number(arr.density)||2,1,4), groove=arr.groove||style;
const put=(i,t,d,p,v)=>{if(t<end&&d>0)out[i].push({t,d:Math.min(d,end-t),p,v})};
for(let off=0;off<end;off+=length){for(const x of melody.notes)put(0,off+x.t,x.d,x.p,x.v);if(n>1&&source.length>1&&!(drum&&n===2)){const bass=source.filter(x=>x!==melody.original).flatMap(x=>x.notes);for(const x of bass)put(1,off+x.t,x.d,x.p,x.v)}}
const canonDegrees = [0, 4, 5, 2, 3, 0, 3, 4];
const canonBass = canonDegrees.map(degree => pcs(root + scale[degree]));
const useCanonHarmony = canon && !plan.minor && source.length > 1 &&
    canonBass.every((pitchClass, index) => {
        const tick = index * 2 * ppq;
        const pitches = all.filter(note => note.t <= tick && note.t + note.d > tick)
            .map(note => note.p);
        return pitches.length && pcs(Math.min(...pitches)) === pitchClass;
    });
let previousChord=[];for(let t=0;t<end;t+=step){const pos=t%length,active=all.filter(x=>x.t<=pos&&x.t+x.d>pos),window=all.filter(x=>x.t<pos+step&&x.t+x.d>pos);if(!window.length)continue;const bass=Math.min(...(active.length?active:window).map(x=>x.p)),hist=Array(12).fill(0);for(const x of window)hist[pcs(x.p)]+=Math.min(pos+step,x.t+x.d)-Math.max(pos,x.t);const degree = canonDegrees[Math.floor(pos / (2 * ppq)) % canonDegrees.length];
const chord = useCanonHarmony ? [0, 2, 4].map(interval => pcs(root + scale[(degree + interval) % 7])) : inferChord(hist,bass,root,plan.minor,step,previousChord);previousChord=chord;const fixed=active.map(x=>x.p),chosen=[];for(let i=source.length>1?2:1;i<n;i++){if(drum&&i===n-1||n===16&&i===15)continue;const [lo,hi]=ranges[i],target=prev[i]??Math.round((lo+hi)/2),candidates=[];for(let p=lo;p<=hi;p++){if(!chord.includes(pcs(p)))continue;if(fixed.some(q=>[1,11].includes(pcs(p-q)))||chosen.some(q=>[0,1,11].includes(pcs(p-q.p))))continue;let cost=voiceCost(p,target,fixed,chosen,prev,i)+Math.abs(p-(lo+hi)/2)*.12;for(let j=0;j<i;j++){const q=chosen.find(x=>x.i===j);if(q&&prev[j]!=null&&prev[i]!=null){const a=pcs(prev[i]-prev[j]),b=pcs(p-q.p);if((a===0||a===7)&&a===b&&(p-prev[i])*(q.p-prev[j])>0)cost+=1000}}candidates.push({p,cost})}candidates.sort((a,b)=>a.cost-b.cost);if(!candidates.length||candidates[0].cost>=1000)continue;const p=candidates[0].p;chosen.push({i,p});const spec=arr.tracks?.[i]||{}, role=spec.role||"pad", hits=role==="arp"||role==="rhythm"?density:1;for(let h=0;h<hits;h++)put(i,Math.round(t+h*step/hits),Math.round(step/hits*(role==="pad"?1:.78)),p,clamp(Math.round(45+20*Math.sin(Math.PI*t/end)+(Number(spec.velocity)||0)),1,127));}for(const x of chosen)prev[x.i]=x.p}
if(drum)out[n-1]=buildRhythm({...rhythmTiming(arr),timeline:arr.timelinePlan,end,ppq,bpm:plan.bpm||100,beats:plan.beats,denominator:plan.denominator,notes:out[0],style:groove,complexity:+$("rhythmComplexity").value/100,variation:+$("rhythmVariation").value/100,human:+$("rhythmHuman").value/100,fills:$("rhythmFills").value,density});return out}

function midi(plan,motif,arr,n,seconds,bpmOverride,canon=false,melody=null,orchestraPreset=null){const bpm=clamp(Math.round(bpmOverride||Number(plan.bpm)||100),40,220), numerator=Number(plan.beats)||4, denominator=Number(plan.denominator)||4, beats=numerator*4/denominator, bars=Math.max(1,orchestraPreset?Math.ceil(orchestraPreset.length/(480*beats)):Math.round(seconds*bpm/60/beats)), root=clamp(Math.round(Number(plan.root)||0),0,11), scale=plan.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11], ppq=480, end=bars*beats*ppq;
const int=(v,d)=>Number.isFinite(Number(v))?Math.round(Number(v)):d, deg=(d)=>scale[((d%7)+7)%7]+12*Math.floor(d/7), chord=canon?[0,4,5,2,3,0,3,4]:Array.isArray(plan.chords)&&plan.chords.length?plan.chords.map(x=>clamp(int(x,0),0,6)):[0,4,5,3], phrase=Array.isArray(motif.notes)&&motif.notes.length?motif.notes.slice(0,64):[[0,1],[2,1],[4,1],[2,1]], programs=[40,73,42,48,46,71,68,41,43,60,56,57,0,47,70,0];
const be=(x,n)=>Array.from({length:n},(_,i)=>(x>>>((n-i-1)*8))&255), vlq=x=>{let a=[x&127];while((x>>>=7))a.unshift((x&127)|128);return a}, chunk=(s,a)=>[...Array.from(s,c=>c.charCodeAt(0)),...be(a.length,4),...a], track=events=>{events.push([end,[255,47,0],2]);events.sort((a,b)=>a[0]-b[0]||a[2]-b[2]);let prev=0,out=[];for(const [t,b] of events){out.push(...vlq(t-prev),...b);prev=t}return chunk("MTrk",out)};
let data=chunk("MThd",[0,1,...be(n+1,2),...be(ppq,2)]);
const tempoEvents=[];
const sourceTempo=orchestraPreset?.tempoMap;
if (sourceTempo) {
    for (const [t,us] of sourceTempo) {
        if(t<=end) tempoEvents.push([t,[255,81,3,...be(us,3)],0]);
    }
} else {
    let previous;
    for(let bar=1;bar<=bars;bar++){
        const us=Math.round(60000000/timelineTempo(arr.timelinePlan,bar,bpm));
        if(us!==previous) tempoEvents.push([(bar-1)*beats*ppq,[255,81,3,...be(us,3)],0]);
        previous=us;
    }
}
data.push(...track([...tempoEvents,[0,[255,88,4,numerator,Math.log2(denominator),denominator===8&&numerator%3===0?36:24,8],0],[0,[255,89,2,(plan.minor?minorSF[root]:majorSF[root])&255,plan.minor?1:0],0]]));
if (orchestraPreset) {
    for (const part of orchestraPreset.parts) {
        const {channel, name, program, volume, pan, notes, expression, drum} = part;
        const title = Array.from(new TextEncoder().encode(name));
        const events = [[0,[255,3,title.length,...title],0]];
        if (!part.shared) events.push(
            [0,[192|channel,program],0], [0,[176|channel,7,volume],0],
            [0,[176|channel,10,pan],0], [0,[176|channel,91,part.reverb??(drum?24:36)],0]);
        if (expression) {
            for (const [fraction, value] of expression) {
                events.push([Math.round(orchestraPreset.length*fraction),[176|channel,11,value],0]);
            }
        }
        for (const [fraction, value] of part.modulation ?? []) {
            events.push([Math.round(orchestraPreset.length*fraction),[176|channel,1,value],0]);
        }
        for (const {t,d,p,v} of notes) {
            events.push([t,[144|channel,p,v],1],[t+d,[128|channel,p,0],0]);
        }
        data.push(...track(events));
    }
    return {bytes:new Uint8Array(data),bars,bpm,key:keys[root]+" "+(plan.minor?"Minor":"Major"),meter:numerator+"/"+denominator};
}
const orchestra=[[40,"lead",55,96,.12],[40,"counter",55,91,.17],[40,"counter",55,91,.22],[41,"pad",48,79,.08],[42,"bass",36,72,0],[43,"bass",28,60,.04],[73,"counter",60,96,.28],[68,"counter",58,88,.34],[71,"counter",50,88,.39],[70,"bass",34,72,.42],[60,"pad",46,77,.48],[56,"counter",55,82,.65],[57,"pad",40,72,.72],[46,"arp",48,91,0],[47,"rhythm",41,57,.65],[48,"pad",48,84,.5]];
const theme=[4,3,2,1,0,-1,0,1];const ref=melody&&melody.mode==="strict"?referenceArrange({...plan,bpm},melody,n,end,ppq,canon,arr):null;const drumEnabled=n>1&&$("rhythmMode").value!=="off"&&($("rhythmMode").value==="on"||arr.drums===true||/節奏|鼓|drum|beat|rhythm/i.test($("prompt").value)||["rock","pop","electronic","jazz"].includes($("musicStyle").value));const style=$("musicStyle").value, classical=stylePrograms[style]||stylePrograms.auto;
for(let i=0;i<n;i++){let ch=i%15>=9?i%15+1:i%15, spec=arr.tracks?.[i]||{}, cfg=orchestra[i], role=canon?cfg[1]:i===0?"lead":roles.includes(spec.role)?spec.role:roles[i%roles.length], pg=canon?cfg[0]:clamp(int(spec.program,programs[i]),0,127);if(style!=="auto")pg=classical[i];else if(ref)pg=clamp(int(spec.program,classical[i]),0,127);if(i===n-1&&(drumEnabled||n===16)){ch=9; pg=0;role="rhythm";}let events=[[0,[192|ch,pg],0]], last=-1;

const start=Math.min(bars-1,Math.floor(bars*(canon?cfg[4]:i===0?0:Math.min(.65,i*.045)))), stop= i===0||role==="bass"?bars:Math.max(start+1,Math.ceil(bars*(.91+(i%3)*.025)));
if(ch!==9)events.push([0,[176|ch,7,95],0]);if(ref){for(const x of ref[i]){const st=timelineState(arr.timelinePlan,Math.floor(x.t/(beats*ppq))+1,pg,ch===9,i===0);const pitch=clamp(x.p+st.transpose,0,127);if(st.enabled)events.push([x.t,[144|ch,pitch,clamp(Math.round(x.v*(ch===9?1:st.gain)),1,127)],1],[x.t+x.d,[128|ch,pitch,0],0]);}for(const x of track(events))data.push(x);continue}if(i===0&&melody&&melody.mode!=="free"){for(let offset=0;offset<end;offset+=melody.length){if(melody.mode==="variation"&&offset>0)break;for(const x of melody.notes){if(offset+x.t>=end)continue;events.push([offset+x.t,[144|ch,x.p,x.v],1],[Math.min(end,offset+x.t+x.d),[128|ch,x.p,0],0])}}if(melody.mode==="strict"){for(const x of track(events))data.push(x);continue}}
const note=(t,d,p,v)=>{t=Math.round(t);d=Math.max(1,Math.round(d));if(t>=end)return;const st=timelineState(arr.timelinePlan,Math.floor(t/(beats*ppq))+1,pg,ch===9,i===0);if(!st.enabled)return;v*=st.gain;p=Math.round(p+st.transpose);const lo=canon?cfg[2]:pg===47?41:pg===43?28:36,hi=canon?cfg[3]:pg===47?57:pg===43?60:96;while(p<lo)p+=12;while(p>hi)p-=12;events.push([t,[144|ch,p,clamp(Math.round(v),1,127)],1],[Math.min(end,t+d),[128|ch,p,0],0])};
for(let b=0;b<bars;b++){if(ch!==9&&!arr.timelinePlan&&(b<start||b>=stop)||i===0&&melody?.mode==="variation"&&b*beats*ppq<melody.length)continue;let base=b*beats*ppq, c=b===bars-1?0:chord[b%chord.length], section=b/bars, vel=clamp(42+52*Math.sin(Math.PI*Math.pow(section,1.8))+int(spec.velocity,0),35,110), oct=role==="bass"?36:role==="lead"?60:48+12*(i%2), pitch=d=>oct+root+deg(d);if(ch!==9)events.push([base,[176|ch,11,clamp(vel+15,0,127)],0]);if(ch===9){if(b===0&&drumEnabled)for(const x of buildRhythm({...rhythmTiming(arr),timeline:arr.timelinePlan,end,ppq,bpm,beats:numerator,denominator,style,complexity:+$("rhythmComplexity").value/100,variation:+$("rhythmVariation").value/100,human:+$("rhythmHuman").value/100,fills:$("rhythmFills").value}))events.push([x.t,[153,x.p,x.v],1],[x.t+x.d,[137,x.p,0],0]);continue}
if(b===bars-1){note(base,beats*ppq*.95,pitch(0),vel);continue}if(pg===47){if(b%2===0||section>.78)note(base,ppq*.7,pitch(c),vel);continue}if(canon&&(role==="lead"||role==="counter")&&i<3){let delay=i*2, pos=b-start-delay;if(pos<0)continue;let d=theme[pos%8];if(pos<8){note(base,beats*ppq*.92,pitch(d),vel);continue}}if(role==="lead"||role==="counter"){let t=0,k=0;while(t<beats&&k<32){let item=phrase[(k+Math.floor((b-start)*beats)+(role==="counter"?i*3:0))%phrase.length];let d=clamp(int(item?.[0],0),-7,14), dur=clamp(Number(item?.[1])||1,.25,2);if(t===0||role==="counter"&&k%2===0)d=c+[0,2,4][Math.abs(d+i)%3];let p=pitch(d+(role==="counter"?-2:0));if(last>=0){while(p-last>9)p-=12;while(last-p>9)p+=12}last=p;note(base+t*ppq,Math.min(dur,beats-t)*ppq*.91,p,vel+(role==="lead"?8:-8));t+=dur;k++}}
else if(role==="bass"){for(let k=0;k<beats;k+=2)note(base+k*ppq,Math.min(2,beats-k)*ppq*.9,pitch(c+(k?4:0)),vel-8)}
else if(role==="pad"){for(let k of [0,2,4])note(base,beats*ppq*.95,pitch(c+k),vel-18)}
else{for(let k=0;k<beats*2;k++)note(base+k*ppq/2,ppq*.42,pitch(c+[0,2,4,2][(k+i)%4]),vel-14)}}
let tr=track(events);for(const x of tr)data.push(x)}
return {bytes:new Uint8Array(data),bars,bpm,key:keys[root]+" "+(plan.minor?"Minor":"Major"),meter:numerator+"/"+denominator};}
function alignImportedKey(melody, plan, tonic, mode) {
    const sourceKey = melody?.sourceKey;
    if (!sourceKey || melody.mode !== "strict") return melody;
    if (tonic === "auto") plan.root = sourceKey.root;
    if (mode === "auto") plan.minor = sourceKey.minor;
    if (plan.minor !== sourceKey.minor) {
        throw Error("鎖定原曲只支援同為大調或同為小調的移調，請保留原曲的大小調");
    }

    const semitones = (plan.root - sourceKey.root + 18) % 12 - 6;
    if (!semitones) return melody;
    const reference = melody.reference.map(track => ({
        ...track,
        notes: track.notes.map(note => {
            const pitch = note.p + semitones;
            if (pitch < 0 || pitch > 127) throw Error("移調超出 MIDI 音域，請選擇其他調性");
            return {...note, p:pitch};
        })
    }));
    const original = reference[melody.reference.indexOf(melody.original)];
    return {...melody, ...original, original, reference};
}

async function run(demo){clearMidiDownload();const revision=downloadRevision;const n=clamp(Math.round(+$("tracks").value||1),1,16), seconds=clamp(+$("seconds").value||60,30,240), bpm=+$("bpm").value||0,key="",model="",tonic=$("tonic").value,mode=$("mode").value,meter=$("meter").value,desc=$("prompt").value.slice(0,1800)+($("musicStyle").value==="auto"?"":"; requested arrangement style: "+$("musicStyle").value);$("generate").disabled=true;$("download").hidden=true;try{let melody=selectedMelody();let p={bpm:100,beats:4,denominator:4,root:2,minor:false,chords:[0,4,5,3]},m={notes:[[0,1],[2,.5],[4,.5],[5,1],[4,1],[2,1],[1,1],[0,2]]},a={tracks:[]};if(!demo&&melody?.mode==="strict"){$("status").textContent="AI 分析編曲提示（保留原曲）";a=await ask(key,model,`Return JSON {tracks:[{"role":"lead","program":40,"velocity":0}],drums:true,density:2,groove:"rock",drumStartBar:1,drumStopBar:null}. Exactly ${n} tracks. roles lead,counter,bass,pad,arp,rhythm; GM program 0-127; velocity offset -15 to 15; drums boolean; density integer 1-4; groove rock,pop,jazz,electronic,orchestral. drumStartBar is first audible drum bar (1-based); drumStopBar is first silent bar or null. Preserve reference notes and harmony. Interpret user request: ${desc}`);}if(!demo&&melody?.mode!=="strict"){$("status").textContent="1/3 樂曲規劃";p=await ask(key,model,"Return JSON only {bpm:100,beats:4,denominator:4,root:0,minor:false,chords:[0,4,5,3]}. root C=0, chords are zero-based diatonic degrees. Plan original music: "+desc+" seconds "+seconds+" BPM override "+bpm+" key "+tonic+" mode "+mode+" meter "+meter+"; beats is numerator, denominator is beat unit; allowed meters "+meters.join(","));p=lock(p,tonic,mode,meter);$("status").textContent+="\n2/3 旋律創作";m=await ask(key,model,"Return JSON {notes:[[0,1],[2,0.5]]} with 16-48 original motif notes; degrees must be signed integers only (e.g. -2), never words or expressions; durations must be positive JSON numbers as [diatonic degree relative to tonic, duration in quarter-note units]. Plan "+JSON.stringify(p)+" request "+desc+" reference MIDI pitches "+JSON.stringify(melody?.notes.slice(0,48)||[]));if(n>1){$("status").textContent+="\n3/3 配器";a=await ask(key,model,"Return JSON {tracks:[{\"role\":\"lead\",\"program\":40,\"velocity\":0}]} with exactly "+n+" tracks. roles lead,counter,bass,pad,arp,rhythm; GM program 0-127; velocity offset -15 to 15. Plan "+JSON.stringify(p)+" motif "+JSON.stringify(m)+" request "+desc)}}p=lock(p,tonic,mode,meter);melody=alignImportedKey(melody,p,tonic,mode);const actualBpm=clamp(Math.round(bpm||Number(p.bpm)||100),40,220),barTicks=p.beats*4/p.denominator*480,totalBars=Math.max(1,Math.round(seconds*actualBpm/60/(barTicks/480)));if(!demo){$("status").textContent="AI 解析自然語言時間軸";const rawPlan=await ask(key,model,timelinePrompt(desc,totalBars,analyzeSections(melody,barTicks,totalBars),n));a.timelinePlan=compileTimeline(rawPlan,totalBars);const explicitTempo=/(?:BPM|tempo|速度|速率|加速|減速|放慢|加快|漸快|漸慢|ritardando|accelerando|ritenuto|slower|faster)/i.test($("prompt").value);if(!explicitTempo){const removed=a.timelinePlan.commands.filter(c=>c.action==="tempoChange").length;a.timelinePlan.commands=a.timelinePlan.commands.filter(c=>c.action!=="tempoChange");if(removed)a.timelinePlan.warnings.push("未明確要求變速，已移除 AI 自動變速指令");}a.timelinePlan.sections=validateSections(rawPlan.sections,totalBars);if(a.timelinePlan.commands.some(c=>c.instrument==="drums"||c.action==="drumFill"||c.action==="transition"))a.drums=true;if(a.drums&&$("rhythmMode").value==="off")a.timelinePlan.warnings.push("鼓組已由介面關閉，鼓組指令不執行");if(a.drums&&n===1)a.timelinePlan.warnings.push("單軌模式無法另加鼓組");}if(!demo){if(revision!==downloadRevision)return;$("timelineReport").textContent=JSON.stringify(a.timelinePlan,null,2);$("status").textContent="請確認編曲指令後才生成 MIDI";if(!await confirmArrangement(revision)){$("status").textContent="已取消生成";return}if(revision!==downloadRevision)return;}const r=midi(p,m,a,n,seconds,bpm,/canon|pachelbel|卡農|卡农/i.test(desc),melody);if(a.timelinePlan)$("timelineReport").textContent=JSON.stringify(a.timelinePlan,null,2);if(revision!==downloadRevision){$("status").textContent="設定已變更，請重新生成 MIDI";return}const link=$("download");if((link.getAttribute("href")||"").startsWith("blob:"))URL.revokeObjectURL(link.href);link.href=URL.createObjectURL(new Blob([r.bytes],{type:"audio/midi"}));link.download="AI-MIDI-"+n+"tracks.mid";link.hidden=false;$("status").textContent=(melody?.mode==="strict"?(demo?"AI 暫時無法使用，已改用原曲保留離線編曲":"AI 提示分析＋原曲保留編曲"):demo?"AI 暫時無法使用，已改用離線規則":"AI 生成")+"完成： "+n+" 軌，"+r.bars+" 小節，"+r.bpm+" BPM，"+r.key+"，"+r.meter+"，"+r.bytes.length+" bytes"+($("rhythmMode").value!=="off"?"；鼓組時間設定：第 "+rhythmTiming(a).startBar+" 小節起"+(Number.isFinite(rhythmTiming(a).stopBar)?"，第 "+rhythmTiming(a).stopBar+" 小節停止":"")+(rhythmTiming(a).fillBars.length?"；指定過門："+rhythmTiming(a).fillBars.join(","):""):"");}catch(e){if(revision!==downloadRevision)return;if(!demo&&e instanceof AIServiceError)return await run(true);$("status").textContent="失敗："+e.message}finally{$("generate").disabled=false}}
$("generate").onclick = () => {
    return lockedMidiMode() ? generateOrchestra() : run(false);
};
function textMelody(s){let t=0;const out=[];for(const token of s.trim().split(/\s+/)){const m=/^([A-Ga-g][#b]?-?\d+|R):(\d+(?:\.\d+)?)$/.exec(token);if(!m)throw Error("音符格式錯誤："+token);const d=Number(m[2])*480;if(!Number.isInteger(d)||d<=0)throw Error("音符長度須為正數且符合480 PPQ");if(m[1]!=="R"){const p=/^([A-Ga-g])([#b]?)(-?\d+)$/.exec(m[1]);const n=({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[p[1].toUpperCase()])+ (p[2]==="#"?1:p[2]==="b"?-1:0)+12*(Number(p[3])+1);if(n<0||n>127)throw Error("音高超出 MIDI 範圍");out.push({t,d,p:n,v:85})}t+=d}return {notes:out,length:t}}
function readMidi(buf){const a=new Uint8Array(buf),v=new DataView(buf);if(String.fromCharCode(...a.slice(0,4))!=="MThd")throw Error("不是 MIDI 檔");const ppq=v.getUint16(12);if(!ppq||ppq&32768)throw Error("不支援 SMPTE MIDI");let pos=8+v.getUint32(4),tracks=[],meta={},drums=[],tempoMap=[];while(pos+8<=a.length){const len=v.getUint32(pos+4),end=pos+8+len;if(end>a.length)throw Error("MIDI 檔案不完整");pos+=8;let t=0,status=0,notes=[],active=new Map(),name="",program,expressionEvents=[];const vl=()=>{let x=0,b,k=0;do{if(pos>=end||++k>4)throw Error("MIDI VLQ 錯誤");b=a[pos++];x=x*128+(b&127)}while(b&128);return x};while(pos<end){t+=vl();let s=a[pos++];if(s<128){pos--;s=status}else if(s<240)status=s;if(s===255){const type=a[pos++],l=vl();if(type===3)name=new TextDecoder().decode(a.subarray(pos,pos+l));if(type===81&&l===3){const us=a[pos]*65536+a[pos+1]*256+a[pos+2];if(us)tempoMap.push({t:Math.round(t*480/ppq),us})}if(type===88&&l>=2&&meta.meter===undefined)meta.meter=a[pos]+"/"+2**a[pos+1];if(type===89&&l>=2&&meta.root===undefined){const sf=a[pos]>127?a[pos]-256:a[pos];meta.minor=a[pos+1]===1;meta.root=(sf*7+(meta.minor?9:0)+120)%12}pos+=l;continue}if(s===240||s===247){const l=vl();pos+=l;continue}if(s<128||s>=240)throw Error("MIDI event 不支援");const p=a[pos++],kind=s&240,w=kind===192||kind===208?0:a[pos++],key=s%16+":"+p;if(kind===192&&program===undefined)program=p;if(kind===176&&p===11)expressionEvents.push([Math.round(t*480/ppq),w]);if(kind===144&&w){if(!active.has(key))active.set(key,[]);active.get(key).push([t,w])}else if(kind===128||kind===144){const q=active.get(key)?.shift();if(q)(s%16===9?drums:notes).push({t:Math.round(q[0]*480/ppq),d:Math.max(1,Math.round((t-q[0])*480/ppq)),p,v:q[1]})}}tracks.push({notes,name,program,expressionEvents,length:Math.round(t*480/ppq)});pos=end}const tempos=new Map([[0,500000]]);
for(const {t,us} of tempoMap)tempos.set(t,us);
tracks.tempoMap=[...tempos].sort((a,b)=>a[0]-b[0]);
meta.bpm=Math.round(60000000/tempos.get(0));
tracks.meta=meta;tracks.drums=drums;return tracks}
function readXML(s){const doc=new DOMParser().parseFromString(s,"application/xml");if(doc.querySelector("parsererror")||doc.documentElement.localName!=="score-partwise")throw Error("僅支援未壓縮 score-partwise MusicXML");const meta={},k=doc.querySelector("attributes key"),sf=Number(k?.querySelector("fifths")?.textContent),mode=k?.querySelector("mode")?.textContent;if(k&&Number.isFinite(sf)&&["major","minor"].includes(mode)){meta.minor=mode==="minor";meta.root=(sf*7+(meta.minor?9:0)+120)%12}const time=doc.querySelector("attributes time");if(time)meta.meter=time.querySelector("beats")?.textContent+"/"+time.querySelector("beat-type")?.textContent;const tempo=Number(doc.querySelector("sound[tempo]")?.getAttribute("tempo"));if(tempo>0)meta.bpm=Math.round(tempo);else{const m=doc.querySelector("metronome"),rate=Number(m?.querySelector("per-minute")?.textContent),unit=m?.querySelector("beat-unit")?.textContent, factor=({whole:4,half:2,quarter:1,eighth:.5,"16th":.25})[unit];if(rate>0&&factor)meta.bpm=Math.round(rate*factor*(m.querySelector("beat-unit-dot")?1.5:1))}const tracks=Array.from(doc.querySelectorAll("part")).map(part=>{let t=0,div=1,last=0,notes=[];for(const measure of part.querySelectorAll("measure"))for(const e of measure.children){const tag=e.localName;if(tag==="attributes"){div=Number(e.querySelector("divisions")?.textContent)||div;continue}const d=Math.round(Number(e.querySelector("duration")?.textContent||0)*480/div);if(tag==="backup"){t-=d;continue}if(tag==="forward"){t+=d;continue}if(tag!=="note"||!d)continue;const chord=!!e.querySelector("chord"),start=chord?last:t,pitch=e.querySelector("pitch");if(pitch){const step=pitch.querySelector("step").textContent,oct=Number(pitch.querySelector("octave").textContent),alt=Number(pitch.querySelector("alter")?.textContent||0),p=12*(oct+1)+({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step])+alt;if(Number.isInteger(p)&&p>=0&&p<=127)notes.push({t:start,d,p,v:85})}if(!chord){last=t;t+=d}}return {notes,length:Math.max(t,...notes.map(x=>x.t+x.d),0)}});tracks.meta=meta;return tracks}
function importedKey(x) {
const m={...imported.meta};let inferred=false;if(m.root===undefined&&x.notes.length){const hist=Array(12).fill(0);for(const n of x.notes)hist[n.p%12]+=n.d;const profiles=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]];let best=-Infinity;for(let mode=0;mode<2;mode++)for(let root=0;root<12;root++){const p=profiles[mode],avg=p.reduce((a,b)=>a+b)/12,score=hist.reduce((a,b,i)=>a+b*(p[(i-root+12)%12]-avg),0)/Math.sqrt(p.reduce((a,b)=>a+(b-avg)**2,0));if(score>best){best=score;m.root=root;m.minor=!!mode}}inferred=true}
return {...m,inferred};
}
function applyImported(){const x=imported[Number($("melodyTrack").value)];if(!x)return;const m=importedKey(x),{inferred}=m;if(m.root!==undefined){$("tonic").value=keys[m.root];$("mode").value=m.minor?"minor":"major"}else{$("tonic").value=$("mode").value="auto"}$("meter").value=meters.includes(m.meter)?m.meter:"auto";$("bpm").value=lockedMidiMode()?0:m.bpm>=40&&m.bpm<=220?m.bpm:0;$("status").textContent="原曲辨識："+(m.root===undefined?"調性未知":keys[m.root]+" "+(m.minor?"Minor":"Major")+(inferred?"（推估）":"（檔案調號）"))+"，"+(m.bpm?m.bpm+" BPM":"速度未知")+"，"+(m.meter||"拍號未知")+"；音軌 "+imported.length+"，選取音軌 "+x.notes.length+" 音符。可手動修改設定。";}
let imported=[], importRevision=0;
$("melodyTrack").onchange=applyImported;
$("melodyFile").onchange=async()=>{const rev=++importRevision;const f=$("melodyFile").files[0];if(!f)return;imported=[];$("melodyTrack").replaceChildren();$("status").textContent="正在讀取 "+f.name;try{const tracks=$("melodySource").value==="midi"?readMidi(await f.arrayBuffer()):readXML(await f.text());if(rev!==importRevision)return;const valid=tracks.map((x,i)=>({x,i})).filter(z=>z.x.notes.length);if(!valid.length)throw Error("找不到可用的旋律音軌（不含鼓組）");imported=tracks;$("melodyTrack").replaceChildren(...valid.map(({x,i})=>new Option("音軌 "+(i+1)+(x.name?" "+x.name:"")+"："+x.notes.length+" 音符",i)));$("melodyTrack").value=String((valid.find(({x})=>/melody|lead|主旋律/i.test(x.name||""))||valid.reduce((a,b)=>b.x.notes.length>a.x.notes.length?b:a)).i);applyImported()}catch(e){if(rev!==importRevision)return;imported=[];$("melodyTrack").replaceChildren();$("melodyFile").value="";$("status").textContent="匯入失敗："+e.message}};
$("melodySource").onchange=()=>{importRevision++;const s=$("melodySource").value;$("melodyText").hidden=s!=="text";$("melodyFile").hidden=$("melodyTrack").hidden=!["midi","xml"].includes(s);imported=[];$("melodyTrack").replaceChildren();$("melodyFile").value="";$("melodyFile").accept=s==="xml"?".xml,.musicxml":".mid,.midi,audio/midi,audio/x-midi,application/octet-stream";$("status").textContent=["midi","xml"].includes(s)?"請選擇參考檔案":""};
function selectedMelody(){const s=$("melodySource").value;if(s==="ai")return null;const x=s==="text"?textMelody($("melodyText").value):imported[Number($("melodyTrack").value)];if(!x?.notes.length||!x.length)throw Error("請提供有效旋律");return {...x,original:x,reference:s==="text"?[x]:imported.filter(y=>y.notes.length),sourceKey:s==="text"?null:importedKey(x),mode:$("melodyMode").value}}

// Invalidate stale downloads on any configuration interaction, including during generation.
let downloadRevision=0;
function clearMidiDownload(){$("trackMixer").hidden=true;$("trackMixerRows").replaceChildren();downloadRevision++;if($("timelineReport"))$("timelineReport").textContent="";const link=$("download");if(link.href.startsWith("blob:"))URL.revokeObjectURL(link.href);link.removeAttribute("href");link.hidden=true;}
for(const event of ["input","change","click"])document.addEventListener(event,e=>{if(e.target.closest("#download,#confirmPlan,#trackMixer"))return;if(e.target.closest("input,select,textarea,button,label"))clearMidiDownload();},true);

function confirmArrangement(revision){return new Promise(resolve=>{const d=$("confirmPlan");d.hidden=false;const finish=v=>{d.hidden=true;document.removeEventListener("input",cancel,true);document.removeEventListener("change",cancel,true);resolve(v)};const cancel=()=>finish(false);document.addEventListener("input",cancel,true);document.addEventListener("change",cancel,true);$("acceptPlan").onclick=()=>finish(revision===downloadRevision);$("rejectPlan").onclick=()=>finish(false)})}

async function generateOrchestra() {
    clearMidiDownload();
    const revision=downloadRevision;
    $("generate").disabled=true;
    try {
        if ($("melodySource").value !== "midi") throw Error("請先選擇 MIDI 匯入並指定主旋律音軌");
        const melody = selectedMelody();
        if (melody.reference.length > 15) throw Error("大型管弦樂編曲最多保留 15 個原曲樂音音軌");
        const sourceKey = melody.sourceKey;
        const meter = $("meter").value === "auto" ? sourceKey.meter : $("meter").value;
        const plan = lock({bpm:sourceKey.bpm || 100, root:sourceKey.root ?? 0,
            minor:sourceKey.minor, beats:4, denominator:4}, "auto", "auto", meters.includes(meter)?meter:"4/4");
        const requested = $("prompt").value.match(/(\d+)\s*(?:個\s*)?(?:音\s*)?[軌轨]|(\d+)\s*tracks?/i);
        const target = clamp(Math.round(Number(requested?.[1] || requested?.[2] || $("tracks").value) || 16), 1, 16);
        $("tracks").value = target;
        const volume = clamp(Number($("orchestraVolume").value || 100), 0, 120);
        const harmony = Number($("orchestraHarmony").value);
        const gate = clamp(Number($("orchestraGate").value || 80), 20, 100);
        const style = $("musicStyle").value;
        const aiEmotion=style === "emotion";
        const backend = aiEmotion || style === "expressive" ? buildExpressiveOrchestra
            : style === "epic" ? buildEpicOrchestra : style === "folk" ? buildFolkArrangement : style === "rock" ? buildRockArrangement : buildOrchestra;
        const arrangement = backend(
            {...melody, beats:plan.beats, barTicks:plan.beats*4/plan.denominator*480},
            imported.drums || [], target, {volume,harmony,gate,percussion:$("rhythmMode").value!=="off"}
        );
        const manualBpm = Number($("bpm").value);
        if (!manualBpm) arrangement.tempoMap = imported.tempoMap;
        let sections, aiUnavailable=false;
        if(aiEmotion){
            const barTicks=plan.beats*4/plan.denominator*480;
            const allowTempo=!manualBpm&&$("emotionTempo").checked;
            const file=$("emotionReference").files[0];
            const reference=file?readMidi(await file.arrayBuffer()):null;
            if(revision!==downloadRevision)return;
            const sourceSummary=describeMidiEmotion(imported,barTicks,80);
            const referenceBar=reference?.meta.meter?.split("/").map(Number);
            const referenceSummary=reference?describeMidiEmotion(reference,referenceBar?1920*referenceBar[0]/referenceBar[1]:barTicks,64):null;
            $("status").textContent="AI 正在分析轉折與配器";
            try{
                const raw=await ask("","",emotionPrompt(sourceSummary,referenceSummary,$("prompt").value,allowTempo));
                sections=validateEmotionPlan(raw,sourceSummary.bars,allowTempo);
            }catch(error){ aiUnavailable=true; }
            if(revision!==downloadRevision)return;
            if(sections){
                $("timelineReport").textContent=sections.map(section=>
                    "第 "+section.startBar+"–"+section.endBar+" 小節｜"+section.label+"\n"+section.evidence+
                    "\n表情 "+section.startExpression+"→"+section.endExpression+
                    "｜銅管 "+(section.brass?"保留":"休息")+"｜打擊 "+(section.percussion?"保留":"休息")+
                    (allowTempo?"｜原速的 "+section.tempoPercent+"%":"")
                ).join("\n\n");
                $("status").textContent="請確認 AI 編曲方案";
                if(!await confirmArrangement(revision)||revision!==downloadRevision){
                    if(revision===downloadRevision)$("status").textContent="已取消生成";
                    return;
                }
                applyEmotionPlan(arrangement,sections,barTicks,[...melody.reference.flatMap(track=>track.notes),...(imported.drums||[])],allowTempo);
            }
        }
        const n = arrangement.parts.length;
        const render = () => {
            const result = midi(plan, {}, {}, n, 0, manualBpm, false, null, arrangement);
            const link = $("download");
            if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
            link.href = URL.createObjectURL(new Blob([result.bytes], {type:"audio/midi"}));
            link.download = (style==="folk"?"MIDI-Folk-":style==="rock"?"MIDI-Rock-":"MIDI-Orchestra-")+n+"tracks.mid";
            link.hidden = false;
            return result;
        };
        const result = render();
        showTrackMixer(arrangement.parts, render);
        const tempoDescription = arrangement.tempoMap
            ? ((sections?.some(section=>section.tempoPercent!==100)?"AI 段落速度":"原曲速度")+"（起始 "+Math.round(60000000/arrangement.tempoMap[0][1])+" BPM，"+arrangement.tempoMap.length+" 段）")
            : "固定 "+result.bpm+" BPM";
        if(!sections)$("timelineReport").textContent = arrangement.parts.map(part => part.name+" · "+part.notes.length+" 音符").join("\n");
        $("status").textContent = (aiUnavailable?"AI 暫時無法提供有效方案，已用離線抒情配器。":sections?"已套用 AI 情緒方案。":"")+(style==="folk"?"民謠":style==="rock"?"搖滾":"大型管弦樂")+"編曲完成： "+n+" 個演奏音軌（上限 "+target+" 軌），"+result.bars+" 小節，"+tempoDescription+"，"+result.meter+
            (arrangement.climaxBar?"。高潮從第 "+arrangement.climaxBar+" 小節開始":"")+
            (style==="folk"||style==="rock"?"":arrangement.parts.some(part=>part.program===47&&!part.drum)?"。定音鼓已加入高潮重拍":"。本次未加入定音鼓");
    } catch (error) {
        if(revision===downloadRevision)$("status").textContent = "失敗："+error.message;
    } finally {
        $("generate").disabled=false;
    }
}

function lockedMidiMode() {
    return $("melodySource").value === "midi" && $("melodyMode").value === "strict";
}
function updateOrchestraControls() {
    $("orchestraControls").hidden = !lockedMidiMode();
    $("emotionControls").hidden = !lockedMidiMode() || $("musicStyle").value!=="emotion";
    $("bpmHint").textContent = lockedMidiMode() ? "（0 = 保留原曲速度與變速）" : "（0 = AI 自動）";
}
$("melodySource").addEventListener("change", updateOrchestraControls);
$("melodyMode").addEventListener("change", updateOrchestraControls);
$("musicStyle").addEventListener("change", updateOrchestraControls);
updateOrchestraControls();

const patchNames = {
    0:"平台鋼琴",4:"電鋼琴",8:"鋼片琴",11:"顫音琴",19:"管風琴",
    24:"古典吉他",25:"鋼弦吉他",32:"原聲貝斯",40:"小提琴",41:"中提琴",
    42:"大提琴",43:"低音提琴",44:"弦樂顫弓",45:"弦樂撥奏",46:"豎琴",
    47:"定音鼓",48:"弦樂合奏 1",49:"弦樂合奏 2",52:"合唱",
    56:"小號",57:"長號",58:"低音號",59:"弱音小號",60:"法國號",
    61:"銅管合奏",65:"中音薩克斯風",68:"雙簧管",69:"英國管",70:"低音管",
    71:"單簧管",72:"短笛",73:"長笛"
};
function showTrackMixer(parts, render) {
    const rows = $("trackMixerRows");
    rows.replaceChildren();
    for (const [index,part] of parts.entries()) {
        const row = document.createElement("div");
        row.className = "mixerRow";
        const name = document.createElement("strong");
        name.textContent = (index+1)+". "+part.name;
        const patchLabel = document.createElement("label");
        patchLabel.textContent = part.drum ? "原曲鼓組" : "GM 音色";
        if (!part.drum) {
            const patch = document.createElement("select");
            patch.replaceChildren(...Array.from({length:128},(_,i)=>
                new Option((i+1)+(patchNames[i]?" · "+patchNames[i]:""),i)));
            patch.value = part.program;
            patch.onchange = () => { part.program = Number(patch.value); render(); };
            patchLabel.append(patch);
        }
        const volumeLabel = document.createElement("label");
        volumeLabel.textContent = "音量（0–127）";
        const volume = document.createElement("input");
        Object.assign(volume,{type:"number",min:0,max:127,value:part.volume});
        volume.onchange = () => {
            if (volume.value === "") { volume.value = part.volume; return; }
            part.volume = clamp(Math.round(Number(volume.value)),0,127);
            volume.value = part.volume;
            render();
        };
        volumeLabel.append(volume);
        row.append(name,patchLabel,volumeLabel);
        rows.append(row);
    }
    $("trackMixer").hidden = false;
}
