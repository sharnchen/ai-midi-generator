"use strict";

function buildOrchestra(melody, sourceDrums, target) {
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
        {spec:["Cello - Foundation",42,86,68], center:48, from:.08, velocity:51},
        {spec:["Viola - Inner Voice",41,84,72], center:58, from:.24, velocity:49, inner:true},
        {spec:["Horn - Climax",60,89,78], center:55, from:.62, to:.91, velocity:68, accent:true},
        {spec:["Flute - Phrase Response",73,82,48], center:77, from:.32, to:.86, velocity:53, response:true},
        {spec:["Trombone - Climax",57,86,86], center:43, from:.72, to:.91, velocity:67, accent:true},
        {spec:["Violins - Upper Harmony",48,88,40], center:70, from:.46, velocity:57, inner:true},
        {spec:["Timpani - Climax Accents",47,87,62], center:43, from:.74, to:.91, velocity:75, accent:true}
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
        for (const layer of layers) {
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
            const p = candidates[0];
            // Release before the supporting source tone changes. Keep rests between accents.
            const supportEnd = Math.max(...sounding.filter(note=>note.p%12===p%12).map(note=>note.t+note.d));
            const d = Math.min(stop-tick, supportEnd-tick, layer.accent?Math.max(1, Math.round(step*.45)):step);
            const v = layer.velocity + Math.round(20*Math.min(1,phase/.8)-22*Math.max(0,(phase-.87)/.13));
            layer.notes.push({t:tick,d,p,v});
            chosen.push(p);
        }
    }
    for (const layer of layers) add(layer.spec, layer.notes, true);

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
