"use strict";

function buildOrchestra(melody, sourceDrums, target, {volume=100, harmony=4, gate=80} = {}) {
    const lead = melody.original;
    const others = melody.reference.filter(track => track !== lead);
    const averagePitch = track => track.notes.reduce((sum, note) => sum + note.p, 0) / track.notes.length;
    const bass = others.reduce((lowest, track) =>
        !lowest || averagePitch(track) < averagePitch(lowest) ? track : lowest, null);
    const length = Math.max(...melody.reference.map(track => track.length),
        ...sourceDrums.map(note => note.t + note.d));
    const instruments = [
        ["Clarinet", 71, 84, 76], ["Violin I", 40, 96, 35],
        ["Flute", 73, 79, 51], ["French Horn", 60, 83, 80],
        ["Violin II", 40, 88, 47], ["Viola", 41, 82, 70],
        ["Concert Grand", 0, 86, 59], ["Harp", 46, 75, 82],
        ["Pizzicato Strings", 45, 76, 45], ["Oboe", 68, 79, 68],
        ["Bassoon", 70, 77, 77], ["String Ensemble", 48, 78, 56],
        ["Viola II", 41, 75, 74], ["Harp II", 46, 70, 85]
    ];
    const parts = [];
    function add(spec, notes, expression = false, drum = false) {
        const [name, program, volume, pan] = spec;
        if (notes.length) parts.push({name, program, volume, pan, notes, expression, drum});
    }

    add(["Oboe - Main Melody", 68, 111, 62], lead.notes);
    if (bass) add(["Contrabass - Original Bass", 43, 96, 62], bass.notes);
    const accompaniment = others.filter(track => track !== bass);
    accompaniment.forEach((track, i) => add(instruments[i], track.notes));
    if (sourceDrums.length) add(["Original Percussion", 0, 74, 64], sourceDrums, false, true);

    if (parts.length > target) {
        throw Error("原曲已有 "+parts.length+" 個演奏音軌，請選擇至少 "+parts.length+" 軌以保留原曲");
    }
    const channelCapacity = 15 + Number(sourceDrums.length > 0);
    const independentParts = Math.min(target, channelCapacity);
    const layers = [
        {spec:["法國號 · 高潮襯托",60,88,76], center:58, from:.60, to:.94, velocity:62, inner:true, horn:true},
        {spec:["定音鼓 · 高潮重拍",47,108,62], center:46, from:.65, to:1, velocity:100, accent:true, timpani:true},
        {spec:["Cello - Foundation",42,91,68], center:44, from:.10, velocity:56},
        {spec:["Violins - Upper Harmony",48,96,40], center:75, from:.43, velocity:67, inner:true},
        {spec:["Viola - Inner Voice",41,84,72], center:57, from:.24, velocity:49, inner:true},
        {spec:["Flute - Phrase Response",73,82,48], center:79, from:.32, to:.86, velocity:53, response:true},
        {spec:["長號 · 終段重拍",57,88,84], center:48, from:.75, to:.94, velocity:67, accent:true, trombone:true}
    ].slice(0, independentParts-parts.length);
    for (const layer of layers) layer.notes = [];

    const source = melody.reference.flatMap(track=>track.notes).sort((a,b)=>a.t-b.t);
    const active = [];
    let next = 0;
    const step = Math.max(1, Math.round((melody.barTicks || 1920) / 2));
    const semitone = (a,b) => [1,11].includes(Math.abs(a-b)%12);
    for (let tick=0; tick<length; tick+=step) {
        const stop = Math.min(tick+step,length);
        while (next<source.length && source[next].t<stop) active.push(source[next++]);
        for (let i=active.length-1;i>=0;i--) if (active[i].t+active[i].d<=tick) active.splice(i,1);
        const sounding = active.filter(note=>note.t<=tick);
        if (!sounding.length) continue;
        const low = sounding.reduce((lowest,note)=>note.p<lowest.p?note:lowest);
        const phase = tick/length;
        const chosen = [];
        const bar = Math.floor(tick/(step*2));
        const accentsFirst = tick%(step*2)===0 && layers[1]?.timpani;
        const ordered = accentsFirst ? [layers[1],layers[0],...layers.slice(2)] : layers;
        for (const layer of ordered) {
            if (chosen.length >= harmony) break;
            if (phase<layer.from || phase>=(layer.to ?? 1)) continue;
            if (layer.accent && tick%(step*2)!==0) continue;
            if (layer.horn && (tick%(step*2)!==0 || bar%4===2)) continue;
            if (layer.trombone && bar%4!==3) continue;
            if (layer.response && lead.notes.some(note=>note.t<stop && note.t+note.d>tick)) continue;
            const tones = new Set(sounding.map(note=>note.p%12));
            if (layer.inner && tones.size<2) continue;
            const guide = layer.notes.at(-1)?.p ?? layer.center;
            const candidates = [];
            for (let pitch=layer.center-7;pitch<=layer.center+7;pitch++) {
                if (layer.inner ? !tones.has(pitch%12) || pitch%12===low.p%12 : pitch%12!==low.p%12) continue;
                if (layer.horn && ![3,4,7,8,9].includes((pitch-low.p+120)%12)) continue;
                if (active.some(note=>semitone(pitch,note.p))) continue;
                if (chosen.some(other=>Math.abs(pitch-other)<4)) continue;
                candidates.push(pitch);
            }
            candidates.sort((a,b)=>(Math.abs(a-guide)+.4*Math.abs(a-layer.center))-
                (Math.abs(b-guide)+.4*Math.abs(b-layer.center)));
            if (!candidates.length) continue;
            const p = candidates[0];
            // Release before the supporting source tone changes.
            const supportEnd = Math.max(...sounding.filter(note=>note.p%12===p%12).map(note=>note.t+note.d));
            const available = Math.min(stop-tick, supportEnd-tick,
                layer.accent ? Math.max(1,Math.round(step*(layer.timpani ? .70 : .45))) : step);
            const d = Math.max(1, Math.floor(available*gate/100));
            const v = layer.velocity + Math.round(22*Math.min(1,phase/.8)-22*Math.max(0,(phase-.90)/.10));
            layer.notes.push({t:tick,d,p,v:Math.min(127,v)});
            chosen.push(p);
        }
    }
    const available = layers.filter(layer=>layer.notes.length).slice(0, independentParts-parts.length);
    for (const layer of available) add(layer.spec, layer.notes, true);
    for (const part of parts) {
        part.volume = Math.min(127, Math.round(part.volume*volume/100));
        if (part.drum) continue;
        part.expression = part.notes === lead.notes
            ? [[0,105],[.38,111],[.64,120],[.78,127],[.91,123],[1,102]]
            : [[0,71],[.30,81],[.52,97],[.68,113],[.79,127],[.90,124],[1,83]];
    }

    let channel = 0;
    for (const part of parts) {
        if (part.drum) {
            part.channel = 9;
            continue;
        }
        if (channel === 9) channel++;
        part.channel = channel++;
    }
    return {parts, length};
}

function buildEpicOrchestra(melody, drums, target, settings) {
    const originalCount = melody.reference.length + Number(drums.length > 0);
    if (originalCount > target || melody.reference.length > 15) {
        throw Error("音軌上限不足以保留全部原曲聲部");
    }
    const {parts,length} = buildOrchestra(melody, drums, originalCount, settings);
    const width = melody.barTicks;
    const source = melody.reference.flatMap(track=>track.notes);
    const accompaniment = melody.reference.filter(track=>track!==melody.original).flatMap(track=>track.notes);
    const last = source.reduce((end,note)=>Math.max(end,note.t+note.d),0);
    const bars = Math.ceil(last/width);
    const window = Math.min(8,Math.max(1,Math.floor(bars/3)));
    const energy = Array(bars).fill(0);
    for (const note of melody.notes) {
        energy[Math.floor(note.t/width)] += note.v/90 + Math.max(0,note.p-65)/15;
    }
    let climaxBar = Math.floor(bars/2), best = -Infinity;
    for (let bar=climaxBar;bar<=bars-window;bar++) {
        const strength = energy.slice(bar,bar+window).reduce((sum,value)=>sum+value,0);
        const score = strength*(1+.65*bar/bars);
        if (score>best) { best=score; climaxBar=bar; }
    }
    const peak = climaxBar*width, release = Math.min(last,(climaxBar+window)*width);
    const build = Math.max(0,peak-4*width);
    const inClimax = tick=>tick>=peak&&tick<release;
    const expression = [[0,70],[build/length,83],[peak/length,127],[release/length,115],[1,76]];
    const lead = melody.original.notes;
    parts[0].program=40;
    parts[0].name="小提琴 · 原曲主旋律";
    parts[0].expression=[[0,103],[peak/length,124],[1,101]];
    const piano = parts.find(part=>part.notes===melody.reference[1]?.notes && part!==parts[0])
        ?? parts.find(part=>!part.drum&&part!==parts[0]);
    if (piano) { piano.program=0; piano.name="鋼琴 · 原曲伴奏"; }

    const strings = [
        {name:"大提琴 · 持續低音",program:42,volume:101,pan:72,center:42,notes:[]},
        {name:"中提琴 · 持續內聲",program:41,volume:93,pan:68,center:55,notes:[]},
        {name:"弦樂合奏 · 持續高聲",program:48,volume:97,pan:40,center:69,notes:[]}
    ];
    const pc = p=>p%12;
    const clash = (p,q)=>[1,11].includes(Math.abs(p-q)%12);
    const boundaries = [...new Set(source.flatMap(note=>[note.t,note.t+note.d]))].sort((a,b)=>a-b);
    const active = [];
    const accompSet = new Set(accompaniment);
    const ordered = source.slice().sort((a,b)=>a.t-b.t);
    let next=0, low=ordered[0].p;
    for (let i=0;i<boundaries.length-1;i++) {
        const t=boundaries[i], end=boundaries[i+1];
        while(next<ordered.length&&ordered[next].t<=t) active.push(ordered[next++]);
        for(let j=active.length-1;j>=0;j--) if(active[j].t+active[j].d<=t) active.splice(j,1);
        const bass = active.filter(note=>accompSet.has(note));
        if (bass.length || (!accompaniment.length && active.length)) {
            low=Math.min(...(bass.length?bass:active).map(note=>note.p));
        }
        const tones = new Set([pc(low),...active.map(note=>pc(note.p))]);
        const chosen=[];
        for(const [index,part] of strings.entries()){
            const previous = part.notes.at(-1);
            const candidates = [];
            for(let p=part.center-6;p<=part.center+6;p++){
                const interval=(p-low+132)%12;
                if(index===0?interval!==0:!tones.has(pc(p))||![0,3,4,7,8,9].includes(interval))continue;
                if(chosen.some(q=>p-q<4||clash(p,q)))continue;
                if(index&&active.some(note=>Math.abs(p-note.p)<=13&&clash(p,note.p)))continue;
                candidates.push({p,cost:Math.abs(p-part.center)+.6*Math.abs(p-(previous?.p??part.center))-(previous?.p===p?9:0)+(index&&!interval?5:0)});
            }
            candidates.sort((a,b)=>a.cost-b.cost);
            if(!candidates.length)continue;
            const p=candidates[0].p;
            if(previous?.p===p&&previous.t+previous.d===t) previous.d=end-previous.t;
            else part.notes.push({t,d:end-t,p,v:index?72:76});
            chosen.push(p);
        }
    }
    const accents=[];
    const pulse=[];
    const horns=[];
    const beat = width / (melody.beats || 4);
    const eighth = Math.max(1,Math.round(beat/2));
    for(let t=build;t<release;t+=eighth) {
        const bass=strings[0].notes.find(note=>note.t<=t&&note.t+note.d>t);
        if(!bass)continue;
        const slot=Math.round((t%width)/eighth);
        const duration=Math.min(Math.round(eighth*settings.gate/100),bass.t+bass.d-t);
        if(duration>=Math.min(45,eighth)&&(inClimax(t)||slot%4===0)){
            pulse.push({t,d:duration,p:bass.p+12,v:inClimax(t)?slot%2?85:104:74});
        }
        if(slot!==0||!inClimax(t))continue;
        accents.push({t,d:Math.min(Math.round(beat*settings.gate/100),bass.t+bass.d-t),p:bass.p,v:111});
        const third=strings[1].notes.find(note=>note.t<=t&&note.t+note.d>t);
        if(third&&Math.floor((t-peak)/width)%2===0) {
            horns.push({t,d:Math.min(third.t+third.d-t,Math.round(beat*settings.gate/100)),p:third.p,v:94});
        }
    }
    const octave=lead.filter(n=>inClimax(n.t)).map(n=>({...n,p:n.p<=115?n.p+12:n.p-12,v:Math.round(n.v*.84)}));
    const additions=[
        strings[0],strings[1],strings[2],
        {name:"低音弦樂 · 高潮前推進",program:42,volume:104,pan:69,notes:pulse},
        {name:"高音小提琴 · 高潮八度",program:40,volume:91,pan:33,notes:octave},
        {name:"定音鼓 · 高潮重拍",program:47,volume:109,pan:63,notes:accents},
        {name:"法國號 · 高潮句首",program:60,volume:99,pan:82,notes:horns}
    ];
    const limit=Math.min(target,15+Number(drums.length>0));
    const selectedParts = additions.filter(part=>part.notes.length).slice(0,limit-parts.length);
    // Keep the cello foundation first, then prioritize the featured climax lines
    // when several added notes overlap the requested density.
    const priority = [42,47,40,60,48,41];
    const order = selectedParts.slice().sort((a,b)=>priority.indexOf(a.program)-priority.indexOf(b.program));
    const changes = [...new Set(order.flatMap(part=>part.notes.flatMap(note=>[note.t,note.t+note.d])))].sort((a,b)=>a-b);
    const voiced = new Map(order.map(part=>[part,[]]));
    for(let i=0;i<changes.length-1;i++){
        const t=changes[i], end=changes[i+1];
        const sounding=order.map(part=>[part,part.notes.find(note=>note.t<=t&&note.t+note.d>t)])
            .filter(([,note])=>note).slice(0,settings.harmony);
        for(const [part,note] of sounding){
            const notes=voiced.get(part), previous=notes.at(-1);
            if(previous?.p===note.p&&previous.v===note.v&&previous.t+previous.d===t&&note.t<t) previous.d=end-previous.t;
            else notes.push({...note,t,d:end-t});
        }
    }
    for (const part of selectedParts) {
        const notes=voiced.get(part);
        if(!notes.length)continue;
        const channel=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!parts.some(existing=>existing.channel===i));
        parts.push({...part,notes,channel,volume:Math.min(127,Math.round(part.volume*settings.volume/100)),expression});
    }
    if(settings.percussion&&!drums.length&&parts.length<target&&release>peak){
        const percussion=[{t:peak,d:Math.min(240,release-peak),p:49,v:103}];
        for(let t=peak;t<release;t+=width) percussion.push({t,d:Math.min(180,release-t),p:35,v:102});
        parts.push({name:"管弦打擊 · 大鼓與鈸",notes:percussion,channel:9,program:0,pan:63,drum:true,
            volume:Math.min(127,Math.round(103*settings.volume/100))});
    }
    return {parts,length,climaxBar:climaxBar+1};
}

function buildExpressiveOrchestra(melody, drums, target, settings) {
    const arrangement = buildEpicOrchestra(melody, drums, target, settings);
    const {parts,length,climaxBar} = arrangement;
    const bar = melody.barTicks;
    const beat = bar/(melody.beats||4);
    const peak = (climaxBar-1)*bar;
    const melodyNotes = melody.original.notes.slice().sort((a,b)=>a.t-b.t);

    function splitPart(part, name, program, pan, take) {
        if(!part||parts.length>=target)return;
        const channel=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!parts.some(existing=>existing.channel===i));
        if(channel===undefined)return;
        const notes=part.notes.filter(take);
        if(!notes.length||notes.length===part.notes.length)return;
        const transferred=new Set(notes);
        part.notes=part.notes.filter(note=>!transferred.has(note));
        parts.push({...part,name,program,channel,pan,notes});
    }
    const soloEnd = Math.max(bar, Math.floor(climaxBar*.35)*bar);
    const entry = melodyNotes.find(note=>note.t>=soloEnd &&
        !melodyNotes.some(other=>other.t<note.t&&other.t+other.d>note.t))?.t;
    if(entry!==undefined)splitPart(parts[0],"雙簧管 · 前段主旋律",68,63,note=>note.t<entry);
    const pulse = parts.find(part=>part.name.includes("高潮前推進"));
    splitPart(pulse,"豎琴 · 過門",46,31,note=>note.t<peak);
    const upper = parts.find(part=>part.name.includes("持續高聲"));
    splitPart(upper,"合唱 · 高潮和聲",52,65,note=>note.t>=peak&&note.t<peak+4*bar);

    const phrases=[];
    for(const note of melodyNotes){
        const end=note.t+note.d;
        const phrase=phrases.at(-1);
        if(!phrase||note.t-phrase.end>=beat*.75||note.t-phrase.start>=4*bar){
            phrases.push({start:note.t,end});
        } else {
            phrase.end=Math.max(phrase.end,end);
        }
    }
    const acousticSustain=new Set([40,41,42,43,48,49,52,56,57,60,68,71,73]);
    for(const part of parts){
        if(!acousticSustain.has(part.program)||part.drum)continue;
        const solo=part.name.includes("主旋律");
        const curve=[];
        const modulation=[];
        let index=0;
        const step=Math.max(1,Math.round(beat/2));
        for(let t=0;t<=length;t+=step){
            while(index+1<phrases.length&&phrases[index+1].start<=t)index++;
            const {start,end}=phrases[index];
            const elapsed=Math.max(0,Math.min(1,(t-start)/Math.max(1,end-start)));
            const breath=t>=start&&t<=end?Math.sin(Math.PI*elapsed):0;
            const build=Math.max(0,1-Math.abs(t-peak-bar*2)/(bar*8));
            curve.push([t/length,Math.round((solo?92:65)+21*breath+12*build)]);
            modulation.push([t/length,Math.round(5+15*breath+10*build)]);
        }
        part.expression=curve;
        part.modulation=modulation;
        part.reverb=solo?52:part.program===52?76:64;
    }
    return arrangement;
}

function buildFolkArrangement(melody, drums, target, settings) {
    const originalCount=melody.reference.length+Number(drums.length>0);
    if(originalCount>target)throw Error("音軌上限不足以保留全部原曲聲部");
    const arrangement=buildOrchestra(melody,drums,originalCount,settings);
    const {parts,length}=arrangement;
    const lead=parts[0];
    Object.assign(lead,{name:"尼龍弦吉他 · 原曲主旋律",program:24,pan:57,reverb:34});
    const backing=parts.filter(part=>part!==lead&&!part.drum);
    for(const [i,part] of backing.entries()){
        part.program=i%2?0:25;
        part.name=(i%2?"鋼琴":"鋼弦吉他")+" · 原曲伴奏 "+(i+1);
        part.volume=Math.round(part.volume*.83);
        part.expression=[[0,85],[.25,103],[.46,83],[.6,105],[.76,90],[.84,115],[1,80]];
        part.reverb=26;
    }
    const accompaniment=backing.flatMap(part=>part.notes);
    const source=accompaniment.length?accompaniment:lead.notes;
    const last=Math.max(...melody.reference.map(track=>track.notes.reduce((end,note)=>Math.max(end,note.t+note.d),0)));
    const bar=melody.barTicks, beat=bar/melody.beats;
    const count=Math.ceil(last/bar);
    const energy=Array(count).fill(0);
    for(const note of lead.notes) energy[Math.floor(note.t/bar)]+=note.v/100;
    const sorted=energy.slice().sort((a,b)=>a-b);
    const threshold=sorted[Math.floor(sorted.length*.60)];
    const strum=[], bass=[], shaker=[];
    const grid=Math.max(1,Math.round(beat/2));
    for(let t=Math.floor(Math.min(...source.map(note=>note.t))/grid)*grid;t<last;t+=grid){
        const index=Math.floor(t/bar), slot=Math.round((t%bar)/grid);
        const fuller=index>=Math.max(2,Math.floor(count*.16))&&index<count-2&&energy[index]>=threshold;
        const active=source.filter(note=>note.t<=t&&note.t+note.d>t);
        if(!active.length)continue;
        const bottom=active.reduce((low,note)=>note.p<low.p?note:low);
        if(slot%4===0&&index>=4){
            const pitch=33+(bottom.p-33+120)%12;
            const d=Math.min(Math.round(beat*.92),bottom.t+bottom.d-t);
            if(d>=60)bass.push({t,d,p:pitch,v:fuller?82:68});
        }
        if(!fuller||slot%2===0)continue;
        const pitches=[...new Set(active.map(note=>48+((note.p%12)+12)%12))]
            .sort((a,b)=>a-b).slice(0,settings.harmony);
        if(pitches.length>=2){
            for(const [i,p] of pitches.entries()){
                const start=t+i*13;
                const ends=active.filter(note=>note.p%12===p%12).map(note=>note.t+note.d);
                const d=Math.min(Math.max(1,Math.round(grid*settings.gate/100)),Math.max(...ends)-start,last-start);
                if(d>=45)strum.push({t:start,d,p,v:72+i*2});
            }
        }
        if(settings.percussion)shaker.push({t,d:Math.min(80,last-t),p:54,v:slot%4===3?63:46});
    }
    for(const spec of [
        {name:"原聲貝斯 · 低音",program:32,pan:65,volume:84,notes:bass},
        {name:"鋼弦吉他 · 副歌刷弦",program:25,pan:83,volume:76,notes:strum},
        {name:"鈴鼓 · 副歌節拍",program:0,pan:68,volume:73,notes:shaker,drum:true}
    ]){
        if(parts.length>=target||!spec.notes.length||spec.drum&&drums.length)continue;
        const channel=spec.drum?9:Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!parts.some(part=>part.channel===i));
        if(channel!==undefined)parts.push({...spec,channel,volume:Math.min(127,Math.round(spec.volume*settings.volume/100)),reverb:24});
    }
    return {parts,length};
}

function buildRockArrangement(melody, drums, target, settings) {
    const originalCount=melody.reference.length+Number(drums.length>0);
    const result=buildOrchestra(melody,drums,Math.min(target,originalCount),settings);
    const {parts,length}=result;
    const sourceByNotes=new Map(melody.reference.map(track=>[track.notes,track]));
    const peak=[[0,85],[.23,97],[.42,109],[.55,88],[.71,102],[.83,127],[.95,116],[1,87]];
    const gain=value=>Math.min(127,Math.round(value*settings.volume/100));
    for(const part of parts){
        if(part.drum){part.volume=gain(103);part.reverb=24;continue;}
        const source=sourceByNotes.get(part.notes);
        const program=source?.program;
        if(source===melody.original){
            Object.assign(part,{program:27,name:"清音電吉他 · 原曲主旋律",volume:gain(114),pan:61});
        }else if(program>=32&&program<=39){
            Object.assign(part,{program:34,name:"電貝斯 · 原曲低音",volume:gain(103)});
        }else if(program>=24&&program<=31){
            Object.assign(part,{program:program>=29?program:26,name:"電吉他 · "+(source.name||"原曲伴奏"),
                volume:gain(program>=29?94:84),pan:program>=29?80:42});
        }else{
            Object.assign(part,{program:program??0,name:"原曲伴奏 · "+(source?.name||part.name),
                volume:gain(program>=48?57:72)});
        }
        part.expression=peak;
        part.reverb=24;
    }

    const bassSource=melody.reference.find(track=>track.program>=32&&track.program<=39)?.notes??[];
    const accompaniment=melody.reference.filter(track=>track!==melody.original).flatMap(track=>track.notes);
    const beat=melody.barTicks/melody.beats;
    const guitar=[];
    const kit=[];
    for(let t=0;t<length;t+=Math.max(1,Math.round(beat/2))){
        const progress=t/length;
        if(progress<.18||progress>=.94||progress>=.48&&progress<.60)continue;
        const slot=Math.round(t/(beat/2));
        const strong=slot%4===0;
        const final=progress>=.74;
        if(settings.percussion&&!drums.length){
            if(slot%2===0)kit.push({t,p:42,d:60,v:final?75:60});
            if(slot%4===2)kit.push({t,p:38,d:95,v:final?105:90});
            if(strong)kit.push({t,p:36,d:105,v:final?113:97});
        }
        if(!strong&&(!final||slot%2!==1))continue;
        const low=bassSource.find(note=>note.t<=t&&note.t+note.d>t);
        if(!low)continue;
        const root=40+(low.p-40+120)%12;
        const interval=Math.round(beat*(strong ? .42 : .20)*settings.gate/100);
        const stop=Math.min(t+interval,low.t+low.d,length);
        if(stop-t<45)continue;
        guitar.push({t,d:stop-t,p:root,v:final?(strong?108:79):88});
        const fifth=(root+7)%12;
        const overlap=accompaniment.filter(note=>note.t<stop&&note.t+note.d>t);
        if(settings.harmony>=2&&overlap.some(note=>note.p%12===fifth)&&
            ![...overlap,...melody.notes].some(note=>note.t<stop&&note.t+note.d>t&&[1,11].includes(Math.abs(note.p-root-7)%12))){
            guitar.push({t,d:stop-t,p:root+7,v:final?97:79});
        }
    }
    const ch=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!parts.some(part=>part.channel===i));
    if(guitar.length&&parts.length<target&&ch!==undefined)
        parts.push({name:"破音吉他 · 副歌重拍",program:30,volume:gain(96),pan:34,notes:guitar,channel:ch,expression:peak,reverb:21});
    if(kit.length&&parts.length<target)
        parts.push({name:"搖滾鼓組",program:0,volume:gain(100),pan:64,notes:kit,channel:9,drum:true});
    return result;
}
