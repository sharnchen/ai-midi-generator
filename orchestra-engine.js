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
    const lowVoice = bass?.notes ?? lead.notes;
    function layer(spec, notes, low, high, windows, gain) {
        if (parts.length >= independentParts) return;
        const additions = notes.filter(note => note.d >= 120 &&
            windows.some(([from, to]) => note.t >= from * length && note.t < to * length))
            .map(note => {
                let pitch = note.p;
                while (pitch < low) pitch += 12;
                while (pitch > high) pitch -= 12;
                return {...note, p:pitch, v:Math.max(1, Math.round(note.v * gain))};
            });
        add(spec, additions, true);
    }
    layer(["Cellos", 42, 86, 71], lowVoice, 43, 59, [[.12,.24],[.32,.47],[.59,1]], .83);
    layer(["Strings - Melody Reinforcement", 48, 86, 49], lead.notes, 60, 83, [[.32,.44],[.69,.95]], .79);
    layer(["Trombones", 57, 82, 85], lowVoice, 40, 55, [[.39,.44],[.74,.8],[.9,1]], .78);
    layer(["Timpani", 47, 83, 63], lowVoice, 41, 55, [[.42,.44],[.93,1]], .88);

    const reinforcement = [
        ["Legato Violins", 40, 84, 41], ["Violas - Lower Octave", 41, 81, 68],
        ["Flute - Upper Octave", 73, 74, 53], ["Clarinet - Lower Octave", 71, 78, 76],
        ["Bassoon - Bass Support", 70, 78, 73], ["Horns - Bass Support", 60, 80, 82],
        ["Harp - Phrase Accents", 46, 72, 50], ["Pizzicato Strings", 45, 76, 44],
        ["Oboe - Melody Support", 68, 73, 65], ["Chamber Strings", 49, 76, 58],
        ["Concert Grand", 0, 75, 62], ["Trumpet - Finale", 56, 75, 83],
        ["String Ensemble - Finale", 48, 79, 52], ["Cello - Bass Support", 42, 78, 66]
    ];
    for (const [index, spec] of reinforcement.entries()) {
        if (parts.length >= independentParts) break;
        const source = index % 3 === 1 ? lowVoice : lead.notes;
        const from = .15 + index % 4 * .15;
        const phrase = source.filter(note => note.t >= from * length && note.t < (from + .3) * length);
        const shift = index % 2 ? -12 : 12;
        const notes = (phrase.length ? phrase : source).map(note => ({
            ...note,
            p:note.p + (note.p + shift >= 0 && note.p + shift <= 127 ? shift : -shift),
            v:Math.max(1, Math.round(note.v * .62))
        }));
        add(spec, notes, true);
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
    if (parts.length < target) {
        // Channel 10 is reserved for drums. An extra melodic track can share the
        // lead channel and patch when each new pitch avoids overlapping lead notes.
        const leadPart = parts[0];
        const notes = [];
        for (const note of lead.notes.slice().sort((a,b)=>a.t-b.t)) {
            const pitches = [12,-12,24,-24,36,-36,48,-48,60,-60,72,-72,84,-84,96,-96,108,-108,120,-120]
                .map(shift=>note.p+shift);
            const pitch = pitches.find(p=>p>=0 && p<=127 && !lead.notes.some(other=>
                other.p===p && other.t<note.t+note.d && note.t<other.t+other.d) &&
                !notes.some(other=>other.p===p && other.t+other.d>note.t));
            if (pitch !== undefined) notes.push({...note,p:pitch,v:Math.max(1,Math.round(note.v*.38))});
        }
        if (!notes.length) throw Error("無法在保留原曲的情況下加入第 16 軌");
        parts.push({name:"Oboe - Octave Support",channel:leadPart.channel,notes,shared:true});
    }
    return {parts, length};
}
