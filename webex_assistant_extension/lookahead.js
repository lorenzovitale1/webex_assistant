/*
 * Polimi Webex Assistant
 * Copyright (C) 2026 Lorenzo Vitale
 * https://github.com/lorenzovitale1/webex_assistant
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 3 or later, with
 * the additional attribution term under Section 7(b) set out in the NOTICE
 * file. See the LICENSE and NOTICE files in the repository root.
 *
 * Any copy or derivative of this code must preserve this notice and the
 * attribution: "Based on Polimi Webex Assistant by Lorenzo Vitale".
 */

// Listens to the audio already loaded but not played yet, so that a skip can slow
// down before the voice comes back. If it cannot be read, content.js falls back to
// the audio being played.

const LEVEL_RATE = 48000;
const LEVEL_WINDOW = 512; // samples measured, the same as the analyser in content.js
const LEVEL_HOP = 1024; // samples between two measures
const LEVEL_STEP = LEVEL_HOP / LEVEL_RATE; // seconds

// safari-web-extension: in Safari, webkit-extension: in other WebKit apps
const IS_SAFARI = typeof chrome !== 'undefined' && /^(safari-web|webkit)-extension:/.test(chrome.runtime.getURL(''));

const LOOK_AHEAD = 2; // seconds; further away, the voice does not matter yet

// --- MP4: just what is needed to know where a piece of audio goes ---

function* mp4Boxes(view, start, end) {
    while (start + 8 <= end) {
        let size = view.getUint32(start), header = 8;
        if (size === 1) {
            size = Number(view.getBigUint64(start + 8));
            header = 16;
        } else if (size === 0) {
            size = end - start;
        }
        if (size < header || start + size > end) return; // cut, or not an MP4
        const type = String.fromCharCode(...new Uint8Array(view.buffer, start + 4, 4));
        yield { type, body: start + header, end: start + size };
        start += size;
    }
}

function findBox(view, { body, end }, ...path) {
    for (const box of mp4Boxes(view, body, end)) {
        if (box.type !== path[0]) continue;
        return path.length === 1 ? box : findBox(view, box, ...path.slice(1));
    }
    return null;
}

const wholeFile = (view) => ({ body: 0, end: view.byteLength });

// The audio track described by an initialization segment, null if there is none.
function audioTrack(view) {
    const moov = findBox(view, wholeFile(view), 'moov');
    if (!moov) return null;
    for (const trak of mp4Boxes(view, moov.body, moov.end)) {
        if (trak.type !== 'trak') continue;
        const hdlr = findBox(view, trak, 'mdia', 'hdlr');
        if (!hdlr || view.getUint32(hdlr.body + 8) !== 0x736f756e) continue; // 'soun'
        const tkhd = findBox(view, trak, 'tkhd');
        const mdhd = findBox(view, trak, 'mdia', 'mdhd');
        const afterDates = (box) => box.body + (view.getUint8(box.body) === 1 ? 20 : 12);
        return {
            id: view.getUint32(afterDates(tkhd)),
            timescale: view.getUint32(afterDates(mdhd)),
            headerEnd: moov.end
        };
    }
    return null;
}

// When the audio of a media segment starts, in seconds, null if it has none.
function audioStart(view, track) {
    const moof = findBox(view, wholeFile(view), 'moof');
    if (!moof) return null;
    for (const traf of mp4Boxes(view, moof.body, moof.end)) {
        if (traf.type !== 'traf') continue;
        const tfhd = findBox(view, traf, 'tfhd');
        const tfdt = findBox(view, traf, 'tfdt');
        if (!tfhd || !tfdt || view.getUint32(tfhd.body + 4) !== track.id) continue;
        const long = view.getUint8(tfdt.body) === 1;
        return Number(long ? view.getBigUint64(tfdt.body + 4) : view.getUint32(tfdt.body + 4)) / track.timescale;
    }
    return null;
}

// How much audio there is in a media segment, in seconds, 0 if it does not say.
// `header` is the initialization segment, for the durations given once for all.
function audioDuration(view, track, header) {
    let total = 0, usual = 0;
    const mvex = findBox(header, wholeFile(header), 'moov', 'mvex');
    for (const trex of mvex ? mp4Boxes(header, mvex.body, mvex.end) : []) {
        if (trex.type === 'trex' && header.getUint32(trex.body + 4) === track.id) usual = header.getUint32(trex.body + 12);
    }
    for (const moof of mp4Boxes(view, 0, view.byteLength)) {
        if (moof.type !== 'moof') continue;
        for (const traf of mp4Boxes(view, moof.body, moof.end)) {
            const tfhd = traf.type === 'traf' && findBox(view, traf, 'tfhd');
            if (!tfhd || view.getUint32(tfhd.body + 4) !== track.id) continue;
            const given = view.getUint32(tfhd.body);
            const skip = (given & 0x1 ? 8 : 0) + (given & 0x2 ? 4 : 0);
            const each = given & 0x8 ? view.getUint32(tfhd.body + 8 + skip) : usual;
            for (const trun of mp4Boxes(view, traf.body, traf.end)) {
                if (trun.type !== 'trun') continue;
                const flags = view.getUint32(trun.body), count = view.getUint32(trun.body + 4);
                if (!(flags & 0x100)) {
                    total += count * each;
                    continue;
                }
                const first = trun.body + 8 + (flags & 0x1 ? 4 : 0) + (flags & 0x4 ? 4 : 0);
                const size = 4 * [0x100, 0x200, 0x400, 0x800].filter((flag) => flags & flag).length;
                for (let i = 0; i < count; i++) total += view.getUint32(first + i * size);
            }
        }
    }
    return total / track.timescale;
}

// --- Levels ---

const fftWindow = Float64Array.from({ length: LEVEL_WINDOW }, (_, i) => {
    const x = 2 * Math.PI * i / LEVEL_WINDOW;
    return 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
});
const fftCos = Float64Array.from({ length: LEVEL_WINDOW / 2 }, (_, i) => Math.cos(2 * Math.PI * i / LEVEL_WINDOW));
const fftSin = Float64Array.from({ length: LEVEL_WINDOW / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / LEVEL_WINDOW));

function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) [re[i], re[j]] = [re[j], re[i]]; // im is still all zeros
    }
    for (let size = 2; size <= n; size *= 2) {
        const half = size / 2, step = n / size;
        for (let start = 0; start < n; start += size) {
            for (let k = 0; k < half; k++) {
                const a = start + k, b = a + half;
                const cos = fftCos[k * step], sin = fftSin[k * step];
                const x = re[b] * cos - im[b] * sin, y = re[b] * sin + im[b] * cos;
                re[b] = re[a] - x; im[b] = im[a] - y;
                re[a] += x; im[a] += y;
            }
        }
    }
}

// Volume every LEVEL_STEP, on the same scale as currentLevel() in content.js, i.e. what
// AnalyserNode.getByteFrequencyData would give: the thresholds are the same for both.
function audioLevels(samples) {
    const levels = new Float32Array(Math.floor((samples.length - LEVEL_WINDOW) / LEVEL_HOP) + 1);
    const re = new Float64Array(LEVEL_WINDOW), im = new Float64Array(LEVEL_WINDOW);
    for (let n = 0; n < levels.length; n++) {
        for (let i = 0; i < LEVEL_WINDOW; i++) re[i] = samples[n * LEVEL_HOP + i] * fftWindow[i];
        im.fill(0);
        fft(re, im);
        let sum = 0;
        for (let i = 0; i < LEVEL_WINDOW / 2; i++) {
            const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / LEVEL_WINDOW);
            sum += Math.max(0, Math.min(255, Math.floor(255 * (db + 100) / 70)));
        }
        levels[n] = sum / (LEVEL_WINDOW / 2) / 255 * 100 * 1.5;
    }
    return levels;
}

// Safari drops the first samples of every piece it decodes, about 0.04 s. Puts the levels
// back in their place, and the first one also where they are missing: a hole would look
// like a voice.
function fillStart(levels, missing) {
    const holes = Math.round(missing / LEVEL_STEP);
    if (!(holes > 0) || !levels.length) return levels;
    const filled = new Float32Array(holes + levels.length).fill(levels[0]);
    filled.set(levels, holes);
    return filled;
}

// The volume of a video along its whole length, where it is known.
class AudioTimeline {
    constructor(auto) {
        this.auto = auto; // AutoThreshold, learning from everything heard
        this.levels = new Float32Array(0);
    }

    add(start, levels) {
        const first = Math.round(start / LEVEL_STEP);
        if (first < 0) return;
        if (first + levels.length > this.levels.length) {
            const longer = new Float32Array((first + levels.length) * 2).fill(NaN);
            longer.set(this.levels);
            this.levels = longer;
        }
        this.levels.set(levels, first);
        for (const level of levels) this.auto.add(level, LEVEL_STEP);
    }

    // undefined if not known
    levelAt(time) {
        const level = this.levels[Math.floor(time / LEVEL_STEP)];
        return level >= 0 ? level : undefined;
    }

    // Seconds of silence left after `time`: up to the voice, or to where nothing is known.
    untilVoice(time, threshold) {
        for (let i = Math.floor(time / LEVEL_STEP); i * LEVEL_STEP < time + LOOK_AHEAD; i++) {
            if (!(this.levels[i] <= threshold)) return Math.max(0, i * LEVEL_STEP - time);
        }
        return Infinity;
    }
}

// --- From buffer-hook.js to the timelines ---

const audioTimelines = new Map(); // video.src -> AudioTimeline
const audioTracks = new Map(); // SourceBuffer number -> { id, timescale, header }

async function hearAhead({ url, buffer, offset, data }) {
    const view = new DataView(data);
    const described = audioTrack(view);
    if (described) audioTracks.set(buffer, { ...described, header: data.slice(0, described.headerEnd) });
    const track = audioTracks.get(buffer);
    const start = track && audioStart(view, track);
    if (start == null) return;

    // Off means off: nothing is analysed
    const { config } = await chrome.storage.local.get('config');
    if (!config?.silenceSkip) return;

    const file = await new Blob([track.header, data.slice(described?.headerEnd ?? 0)]).arrayBuffer();
    const audio = await new OfflineAudioContext(1, 1, LEVEL_RATE).decodeAudioData(file);
    const samples = audio.getChannelData(0);
    for (let c = 1; c < audio.numberOfChannels; c++) {
        const channel = audio.getChannelData(c);
        for (let i = 0; i < samples.length; i++) samples[i] += channel[i];
    }
    for (let i = 0; i < samples.length; i++) samples[i] /= audio.numberOfChannels;

    if (!audioTimelines.has(url)) audioTimelines.set(url, new AudioTimeline(new AutoThreshold()));
    let levels = audioLevels(samples);
    if (IS_SAFARI) {
        const expected = audioDuration(view, track, new DataView(track.header));
        levels = fillStart(levels, expected - samples.length / LEVEL_RATE);
    }
    audioTimelines.get(url).add(start + offset, levels);
}

if (typeof module !== 'undefined') {
    module.exports = { LEVEL_RATE, LEVEL_STEP, audioTrack, audioStart, audioDuration, audioLevels, fillStart, AudioTimeline };
} else {
    let queue = Promise.resolve();
    window.addEventListener('message', (event) => {
        if (event.source !== window || event.data?.type !== 'polimi-webex-assistant:audio') return;
        event.stopImmediatePropagation(); // not for the page
        // Encrypted or unknown audio: content.js goes on without it
        queue = queue.then(() => hearAhead(event.data)).catch(() => {});
    });
}
