// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { silenceSettings, watchTime, AutoThreshold, SilenceSkipper } = require('../webex_assistant_extension/silence.js');

const TICK = 0.0107;

// Plays a fake recording. levelAt(t) is its volume; returns resume points and wall time.
function play(skipper, levelAt, duration, { config = {}, speed = 1 } = {}) {
    const resumes = [];
    let t = 0, wall = 0, rate = speed;
    while (t < duration && wall < duration * 3) {
        const settings = silenceSettings({ threshold: 2, ...config }, skipper.auto.value);
        const action = skipper.step(t, levelAt(t), settings, speed);
        if (action?.type === 'skip') rate = settings.skipSpeed;
        if (action?.type === 'resume') { resumes.push(action.at); t = action.at; rate = speed; }
        t += TICK * rate;
        wall += TICK;
    }
    assert.ok(t >= duration, 'playback got stuck');
    return { resumes, wall };
}

// 6 s of voice, 4 s of silence, repeated. Voice has short dips between words.
const lecture = (noise, voice) => (t) => {
    const jitter = Math.sin(t * 91) * 1.5;
    const speaking = t % 10 < 6 && t % 0.5 < 0.42;
    return Math.max(0, (speaking ? voice : noise) + jitter);
};

for (const [noise, voice] of [[0, 25], [12, 40], [30, 60]]) {
    test(`auto threshold separates noise ${noise} from voice ${voice}`, () => {
        const auto = new AutoThreshold();
        for (let t = 0; t < 60; t += TICK) auto.add(lecture(noise, voice)(t), TICK);
        assert.ok(auto.value > noise + 1.5 && auto.value < voice - 5, `threshold ${auto.value}`);
    });

    test(`resumes shortly before the voice, noise ${noise}`, () => {
        const { resumes, wall } = play(new SilenceSkipper(), lecture(noise, voice), 120);
        assert.ok(resumes.length >= 10, `${resumes.length} resumes`);
        for (const at of resumes) {
            const early = Math.ceil(at / 10) * 10 - at; // voice starts at multiples of 10
            assert.ok(early >= 0.3 && early < 1.2, `resumed ${early}s before the voice`);
        }
        assert.ok(wall < 100, `took ${wall}s`);
    });
}

test('voice barely above the noise is not skipped', () => {
    const auto = new AutoThreshold();
    for (let t = 0; t < 60; t += TICK) auto.add(lecture(38, 42)(t), TICK);
    assert.ok(auto.value < 42, `threshold ${auto.value}`);
});

test('lower levels measured while skipping do not move the threshold', () => {
    const skipper = new SilenceSkipper();
    const levels = lecture(12, 40);
    play(skipper, (t) => levels(t) - (skipper.isSkipping ? 6 : 0), 120);
    assert.ok(skipper.auto.value > 14, `threshold ${skipper.auto.value}`);
});

test('a noise heard only while skipping cannot loop forever', () => {
    const skipper = new SilenceSkipper();
    const config = { autoSilence: false, threshold: 2, silenceDuration: 0, skipSpeed: 16 };
    play(skipper, (t) => (skipper.isSkipping && t % 5 < 0.2 ? 30 : 0), 60, { config });
});

test('buffering is not silence', () => {
    const skipper = new SilenceSkipper();
    const settings = { threshold: 2, silenceDuration: 0.5, skipSpeed: 8 };
    skipper.step(1, 30, settings, 1);
    for (let i = 0; i < 500; i++) assert.equal(skipper.step(1, 0, settings, 1), null);
    assert.equal(skipper.auto.seen, 0);
});

test('remaining time estimate matches the real one', () => {
    const skipper = new SilenceSkipper();
    play(skipper, lecture(5, 40), 1200);
    const estimate = watchTime(1200, 1, 8, skipper.ratio);
    const { wall } = play(new SilenceSkipper(), lecture(5, 40), 1200);
    assert.ok(Math.abs(estimate - wall) / wall < 0.05, `estimate ${estimate}, real ${wall}`);
});

test('watchTime without silences is just the speed', () => {
    assert.equal(watchTime(100, 2, 8, 0), 50);
    assert.equal(watchTime(100, 10, 8, 0.5), 10); // skipping slower than playback never happens
});

test('manual values win when automatic is off', () => {
    const manual = { autoSilence: false, threshold: 7, silenceDuration: 2, skipSpeed: 4 };
    assert.deepEqual(silenceSettings(manual, 20), { threshold: 7, silenceDuration: 2, skipSpeed: 4 });
    assert.equal(silenceSettings({ ...manual, autoSilence: true }, 20).threshold, 20);
    assert.equal(silenceSettings({ threshold: 7 }, null).threshold, 7);
});
