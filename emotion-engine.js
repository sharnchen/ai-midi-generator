"use strict";

function describeMidiEmotion(tracks, barTicks, sampleLimit) {
    const voices = [...tracks.filter(track=>track.notes.length)];
    if (tracks.drums?.length) voices.push({notes:tracks.drums,program:-1});
    const bars = Math.max(1,Math.ceil(Math.max(...voices.map(track=>track.notes.reduce((end,note)=>Math.max(end,note.t+note.d),0)),
        ...tracks.map(track=>track.length))/barTicks));
    const stride = Math.max(1,Math.ceil(bars/sampleLimit));
    const data = Array.from({length:Math.ceil(bars/stride)},(_,i)=>[i*stride+1,0,0,0,0,127,0,0]);
    for (const [voice,track] of voices.entries()) {
        const used=new Set();
        for (const note of track.notes) {
            const group=Math.floor(note.t/barTicks/stride);
            const row=data[group];
            row[1]++;
            row[2]+=note.v;
            if(track.program!==-1) {
                row[5]=Math.min(row[5],note.p);
                row[6]=Math.max(row[6],note.p);
            }
            used.add(group);
        }
        for(const group of used){
            data[group][3]++;
            if(voice<24)data[group][7]|=1<<voice;
        }
    }
    const dynamics=data.map(()=>[127,0]);
    for(const track of tracks)for(const [t,value] of track.expressionEvents??[]){
        const index=Math.min(dynamics.length-1,Math.floor(t/barTicks/stride));
        dynamics[index][0]=Math.min(dynamics[index][0],value);
        dynamics[index][1]=Math.max(dynamics[index][1],value);
    }
    for(const [index,row] of data.entries()){
        row[2]=row[1]?Math.round(row[2]/row[1]):0;
        row[4]=dynamics[index][1]?dynamics[index].join("-"):"";
        if(row[5]===127)row[5]=0;
    }
    return {bars,stride,programs:voices.slice(0,24).map(t=>t.program??null),data,
        tempo:(tracks.tempoMap??[]).slice(0,16).map(([t,us])=>[+(t/barTicks+1).toFixed(2),Math.round(60000000/us)])};
}

function emotionPrompt(source, reference, description, allowTempo) {
    return `You are an orchestral arranger. Infer emotional transitions from MIDI summaries.
Rows: [firstBar, noteAttacks, meanVelocity, activeTracks, CC11range, lowestPitch, highestPitch, trackMask].
Track mask bit positions refer to the programs list, GM is zero-based, -1 is percussion.
Compare reference if supplied; adapt ideas to source sections and do not copy reference bar numbers blindly.
Use Traditional Chinese for labels and evidence. Original notes, harmony and arrangement voices are preserved.
Output only JSON {"sections":[{"startBar":1,"endBar":8,"label":"前奏","evidence":"說明資料依據","startExpression":75,"endExpression":95,"brass":false,"percussion":false,"tempoPercent":100}]}.
Return 1–12 consecutive sections covering source bars 1–${source.bars}. Expression 40–127. Use different levels for introduction, retreat, build, climax and release as the data supports. Use brass and percussion in selected sections. ${allowTempo?"Tempo percent is 70–115 relative to original; keep 100 outside meaningful transition.":"Tempo percent must be 100."}
Request: ${description.slice(0,350)}
Source: ${JSON.stringify(source)}
Reference: ${reference?JSON.stringify(reference):"none"}`;
}

function validateEmotionPlan(raw,bars,allowTempo) {
    const sections=raw?.sections;
    if(!Array.isArray(sections)||!sections.length||sections.length>12)throw Error("AI 未提供有效段落");
    let next=1;
    const bounded=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
    const validated=sections.map(section=>{
        if(!section||section.startBar!==next||!bounded(section.endBar,next,bars)||
           !bounded(section.startExpression,40,127)||!bounded(section.endExpression,40,127)||
           typeof section.brass!=="boolean"||typeof section.percussion!=="boolean"||
           typeof section.label!=="string"||typeof section.evidence!=="string")throw Error("AI 段落設定無效");
        next=section.endBar+1;
        return {...section,label:section.label.slice(0,40),evidence:section.evidence.slice(0,160),
            tempoPercent:allowTempo&&bounded(section.tempoPercent,70,115)?section.tempoPercent:100};
    });
    if(next!==bars+1)throw Error("AI 段落未涵蓋全曲");
    return validated;
}

function applyEmotionPlan(arrangement,sections,barTicks,sourceNotes,allowTempo) {
    const originals=new Set(sourceNotes);
    const at=t=>sections.find(section=>t<section.endBar*barTicks)??sections.at(-1);
    for(const part of arrangement.parts){
        const isBrass=[56,57,60,61].includes(part.program)&&!part.drum;
        const isPercussion=part.drum||part.program===47;
        if(isBrass||isPercussion){
            part.notes=part.notes.filter(note=>{
                if(originals.has(note))return true;
                const section=at(note.t);
                return isPercussion?section.percussion:section.brass;
            });
        }
        if(!part.drum&&part.program!==47){
            const curve=[];
            const step=Math.max(1,Math.round(barTicks/8));
            const baseline=part.expression||[];
            let index=0;
            for(let t=0;t<arrangement.length;t+=step){
                const section=at(t), fraction=t/arrangement.length;
                while(index+1<baseline.length&&baseline[index+1][0]<=fraction)index++;
                const previous=baseline[index]?.[1]??100;
                const offset=(t-(section.startBar-1)*barTicks)/((section.endBar-section.startBar+1)*barTicks);
                const dynamics=section.startExpression+(section.endExpression-section.startExpression)*offset;
                curve.push([fraction,Math.max(1,Math.min(127,Math.round(dynamics+(previous-90)*.45)))]);
            }
            part.expression=curve;
        }
    }
    arrangement.parts=arrangement.parts.filter(part=>part.notes.length);
    if(!allowTempo||!arrangement.tempoMap)return;
    const original=arrangement.tempoMap;
    const ticks=[...new Set([...original.map(([t])=>t),...sections.map(s=>(s.startBar-1)*barTicks)])].sort((a,b)=>a-b);
    let index=0;
    arrangement.tempoMap=ticks.map(t=>{
        while(index+1<original.length&&original[index+1][0]<=t)index++;
        return [t,Math.min(0xffffff,Math.round(original[index][1]*100/at(t).tempoPercent))];
    });
}
