"use strict";

function buildOrchestra(melody, sourceDrums) {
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

    // Keep every original part. Use only remaining channels for octave doublings.
    const lowVoice = bass?.notes ?? lead.notes;
    function layer(spec, notes, low, high, windows, gain) {
        if (parts.length >= 15 + Number(sourceDrums.length > 0)) return;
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
