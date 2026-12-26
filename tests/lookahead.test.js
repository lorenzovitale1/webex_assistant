// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { silenceSettings, AutoThreshold, SilenceSkipper } = require('../webex_assistant_extension/silence.js');
const { LEVEL_RATE, LEVEL_STEP, audioTrack, audioStart, audioDuration, audioLevels, fillStart, AudioTimeline } =
    require('../webex_assistant_extension/lookahead.js');

// --- A minimal fragmented MP4 ---
const u32 = (...values) => Buffer.concat(values.map((v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; }));
const box = (type, ...content) => {
    const body = Buffer.concat(content);
    return Buffer.concat([u32(body.length + 8), Buffer.from(type), body]);
};
const view = (...parts) => { const b = Buffer.concat(parts); return new DataView(new Uint8Array(b).buffer); };

const trak = (id, handler, timescale) => box('trak',
    box('tkhd', u32(0, 0, 0, id)),
    box('mdia', box('mdhd', u32(0, 0, 0, timescale, 0)), box('hdlr', u32(0, 0), Buffer.from(handler))));
const init = Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', trak(1, 'vide', 90000), trak(2, 'soun', 48000))]);
const traf = (id, time) => box('traf', box('tfhd', u32(0, id)), box('tfdt', u32(1 << 24, 0, time)));
const media = Buffer.concat([box('moof', traf(1, 90000 * 7), traf(2, 48000 * 30)), box('mdat', Buffer.alloc(50))]);

test('finds the audio track and when a segment starts', () => {
    const track = audioTrack(view(init));
    assert.deepEqual(track, { id: 2, timescale: 48000, headerEnd: init.length });
    assert.equal(audioStart(view(media), track), 30);
    assert.equal(audioStart(view(init, media), track), 30); // Webex sends them together
});

test('finds how much audio a segment holds, wherever its durations are', () => {
    const track = { id: 2, timescale: 48000 };
    const segment = (tfhd, ...truns) => view(box('moof',
        box('traf', box('tfhd', u32(0, 1)), box('trun', u32(0, 999))), // video
        box('traf', box('tfhd', tfhd), ...truns.map((trun) => box('trun', trun)))));
    const usual = view(box('moov', box('mvex', box('trex', u32(0, 1, 1, 5, 0, 0)), box('trex', u32(0, 2, 1, 1024, 0, 0)))));
    const none = view(box('moov'));

    // In the initialization segment, in the fragment, or for each sample
    assert.equal(audioDuration(segment(u32(0, 2), u32(0, 94)), track, usual), 94 * 1024 / 48000);
    assert.equal(audioDuration(segment(u32(0x2 | 0x8, 2, 1, 2048), u32(0, 10), u32(0, 5)), track, usual), 15 * 2048 / 48000);
    assert.equal(audioDuration(segment(u32(0, 2), u32(0x1 | 0x100 | 0x200, 2, 80, 1000, 7, 1400, 7)), track, usual), 2400 / 48000);
    assert.equal(audioDuration(segment(u32(0, 2), u32(0, 94)), track, none), 0);
});

test('levels missing at the start of a segment do not move the others', () => {
    const levels = Float32Array.of(1, 2, 3);
    assert.deepEqual([...fillStart(levels, 2112 / LEVEL_RATE)], [1, 1, 1, 2, 3]);
    assert.equal(fillStart(levels, 0), levels);
    assert.equal(fillStart(levels, -1), levels); // duration not known
});

test('ignores what is not audio in an MP4', () => {
    assert.equal(audioTrack(view(media)), null);
    assert.equal(audioTrack(view(box('moov', trak(1, 'vide', 90000)))), null);
    assert.equal(audioStart(view(init), { id: 2, timescale: 48000 }), null);
    assert.equal(audioTrack(view(Buffer.alloc(100, 7))), null);
    assert.equal(audioTrack(view(init.subarray(0, 60))), null); // cut
});

test('a tone is louder than silence, and each level is where it belongs', () => {
    const samples = new Float32Array(LEVEL_RATE); // 1 s, tone in the second half
    for (let i = LEVEL_RATE / 2; i < LEVEL_RATE; i++) samples[i] = 0.3 * Math.sin(i / 10) + 0.1 * Math.sin(i * 1.7);
    const levels = audioLevels(samples);
    assert.equal(levels[Math.floor(0.4 / LEVEL_STEP)], 0);
    assert.ok(levels[Math.floor(0.6 / LEVEL_STEP)] > 5);
});

// Speech levels with dips between words, and a pause of the given length every 20 s
const lecture = (pause) => (t) => (t % 20 < 20 - pause && t % 0.5 < 0.42 ? 40 : 5);
const hear = (levelAt, from, to) => {
    const timeline = new AudioTimeline(new AutoThreshold());
    timeline.add(from, Float32Array.from({ length: Math.round((to - from) / LEVEL_STEP) }, (_, i) => levelAt(from + i * LEVEL_STEP)));
    return timeline;
};

test('knows the time left before the voice, and where it knows nothing', () => {
    const timeline = hear(lecture(5), 100, 160);
    assert.equal(timeline.levelAt(50), undefined);
    assert.equal(timeline.levelAt(1e6), undefined);
    assert.ok(Math.abs(timeline.untilVoice(119, 20) - 1) < 0.05);
    assert.equal(timeline.untilVoice(116, 20), Infinity);
    assert.ok(timeline.untilVoice(159.5, 20) < 0.6); // nothing known after 160
});

for (const pause of [2, 5, 18]) {
    test(`a ${pause} s pause is over at normal speed`, () => {
        const levelAt = lecture(pause), timeline = hear(levelAt, 0, 200), skipper = new SilenceSkipper();
        skipper.auto = timeline.auto;
        const rates = new Set();
        let rate = 1.5;
        for (let t = 0; t < 180; t += 0.0107 * rate) {
            const settings = silenceSettings({}, skipper.auto.value, skipper.silentFor, 60, (threshold) => timeline.untilVoice(t, threshold));
            skipper.step(t, timeline.levelAt(t), settings, 1.5);
            rate = skipper.isSkipping ? Math.max(settings.skipSpeed, 1.5) : 1.5;
            rates.add(rate);
            if (levelAt(t) === 40 || levelAt(t + 0.2) === 40) assert.equal(rate, 1.5, `${rate}× at ${t}`);
        }
        assert.ok(rates.has(pause === 2 ? 4 : 16), [...rates].join());
    });
}
