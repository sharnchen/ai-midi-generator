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
        {spec:["Brass Section - Climax",61,105,77], center:60, from:.62, to:.94, velocity:86, inner:true, tutti:true},
        {spec:["定音鼓 · 高潮重拍",47,108,62], center:46, from:.65, to:1, velocity:100, accent:true, timpani:true},
        {spec:["Cello - Foundation",42,91,68], center:44, from:.10, velocity:56},
        {spec:["Violins - Upper Harmony",48,96,40], center:75, from:.43, velocity:67, inner:true},
        {spec:["Viola - Inner Voice",41,84,72], center:57, from:.24, velocity:49, inner:true},
        {spec:["Flute - Phrase Response",73,82,48], center:79, from:.32, to:.86, velocity:53, response:true},
        {spec:["Trombone - Climax",57,96,86], center:49, from:.70, to:.94, velocity:78, accent:true}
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
        const accentsFirst = tick%(step*2)===0 && layers[1]?.timpani;
        const ordered = accentsFirst ? [layers[1],layers[0],...layers.slice(2)] : layers;
        for (const layer of ordered) {
            if (chosen.length >= harmony) break;
            if (phase<layer.from || phase>=(layer.to ?? 1)) continue;
            if (layer.accent && tick%(step*2)!==0) continue;
            if (layer.response && lead.notes.some(note=>note.t<stop && note.t+note.d>tick)) continue;
            const tones = new Set(sounding.map(note=>note.p%12));
            if (layer.inner && tones.size<2) continue;
            const guide = layer.notes.at(-1)?.p ?? layer.center;
            const candidates = [];
            for (let pitch=layer.center-7;pitch<=layer.center+7;pitch++) {
                if (layer.inner ? !tones.has(pitch%12) || pitch%12===low.p%12 : pitch%12!==low.p%12) continue;
                if (active.some(note=>semitone(pitch,note.p))) continue;
                if (chosen.some(other=>Math.abs(pitch-other)<4)) continue;
                candidates.push(pitch);
            }
            candidates.sort((a,b)=>(Math.abs(a-guide)+.4*Math.abs(a-layer.center))-
                (Math.abs(b-guide)+.4*Math.abs(b-layer.center)));
            if (!candidates.length) continue;
            const pitches = [candidates[0]];
            if (layer.tutti && chosen.length+1<harmony) {
                const complement = candidates.find(p=>p%12!==pitches[0]%12 && Math.abs(p-pitches[0])>=4);
                if (complement !== undefined) pitches.push(complement);
            }
            for (const p of pitches) {
                // Release before the supporting source tone changes.
                const supportEnd = Math.max(...sounding.filter(note=>note.p%12===p%12).map(note=>note.t+note.d));
                const available = Math.min(stop-tick, supportEnd-tick, layer.accent?Math.max(1, Math.round(step*(layer.timpani ? .70 : .45))):step);
                const d = Math.max(1, Math.floor(available*gate/100));
                const v = layer.velocity + Math.round(22*Math.min(1,phase/.8)-22*Math.max(0,(phase-.90)/.10));
                layer.notes.push({t:tick,d,p,v:Math.min(127,v)});
                chosen.push(p);
            }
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
