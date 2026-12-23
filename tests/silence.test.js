// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { SKIP_LEVELS, silenceSettings, watchTime, bufferedAhead, AutoThreshold, SilenceSkipper } = require('../webex_assistant_extension/silence.js');

const TICK = 0.0107;

// Plays a fake recording. levelAt(t) is its volume; returns resume points, positions and wall time.
function play(skipper, levelAt, duration, { config = {}, speed = 1 } = {}) {
    const resumes = [], rates = new Set();
    let t = 0, wall = 0, rate = speed;
    while (t < duration && wall < duration * 3) {
        const settings = silenceSettings({ threshold: 2, ...config }, skipper.auto.value, skipper.silentFor);
        if (skipper.isSkipping) { rate = settings.skipSpeed; rates.add(rate); }
        const action = skipper.step(t, levelAt(t), settings, speed);
        if (action === 'skip') rate = settings.skipSpeed;
        if (action === 'resume') { resumes.push(t); rate = speed; }
        t += TICK * rate;
        wall += TICK;
    }
    assert.ok(t >= duration, 'playback got stuck');
    return { resumes, wall, rates: [...rates] };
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

    test(`resumes as soon as the voice is back, noise ${noise}`, () => {
        const { resumes, wall } = play(new SilenceSkipper(), lecture(noise, voice), 120);
        assert.ok(resumes.length >= 10, `${resumes.length} resumes`);
        for (const at of resumes) {
            const late = at % 10; // voice starts at multiples of 10
            assert.ok(late < 0.1, `resumed ${late}s after the voice`);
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

test('buffered video ahead of the current position', () => {
    const ranges = (...list) => ({ length: list.length, start: (i) => list[i][0], end: (i) => list[i][1] });
    assert.equal(bufferedAhead(ranges([0, 10], [20, 50]), 25), 25);
    assert.equal(bufferedAhead(ranges([0, 10], [20, 50]), 15), 0);
    assert.equal(bufferedAhead(ranges(), 0), 0);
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
    const estimate = watchTime(1200, 1, skipper.skipSpeed, skipper.ratio);
    const { wall } = play(new SilenceSkipper(), lecture(5, 40), 1200);
    assert.ok(Math.abs(estimate - wall) / wall < 0.05, `estimate ${estimate}, real ${wall}`);
});

// Voice with short dips between words, and one pause.
const onePause = (from, to) => (t) => ((t < from || t > to) && t % 0.5 < 0.42 ? 40 : 5);

test('the longer the pause, the faster the skip', () => {
    assert.deepEqual(play(new SilenceSkipper(), onePause(10, 13), 20).rates, [4]);
    assert.deepEqual(play(new SilenceSkipper(), onePause(10, 20), 30).rates, [4, 8]);
    assert.deepEqual(play(new SilenceSkipper(), onePause(10, 70), 80).rates, [4, 8, 16]);
});

test('each level has its own speeds', () => {
    const speeds = (skipLevel, untilVoice) => [1, 10, 60].map((s) =>
        silenceSettings({ skipLevel }, 10, untilVoice ? 0 : s, Infinity, untilVoice && (() => s)).skipSpeed);
    assert.deepEqual(Object.keys(SKIP_LEVELS), ['light', 'balanced', 'intense']);
    assert.deepEqual(speeds('light', false), [4, 4, 4]);
    assert.deepEqual(speeds('balanced', false), [4, 8, 16]);
    assert.deepEqual(speeds('intense', false), [8, 16, 16]);
    assert.deepEqual(speeds('light', true), [4, 4, 4]);
    assert.deepEqual(speeds('balanced', true), [8, 16, 16]);
    assert.deepEqual(speeds('intense', true), [8, 16, 16]);
    assert.deepEqual(speeds(undefined, true), speeds('balanced', true)); // saved before levels existed
});

test('a pause known to be long is skipped sooner, a short one is left alone', () => {
    // Delay after `passed` seconds of silence with `left` still to come
    const delay = (passed, left, config = {}) =>
        silenceSettings({ speed: 1, ...config }, 10, passed, Infinity, () => left).silenceDuration;
    assert.equal(delay(0, 5), 0.2);
    assert.equal(delay(0, 1), 0.7);
    assert.equal(delay(4.7, 0.3), 0.2); // still the same long pause near its end
    assert.equal(delay(0, 1.4), 0.2);
    assert.equal(delay(0, 1.4, { speed: 2 }), 0.7); // it lasts half as long to the listener
    assert.equal(silenceSettings({ speed: 1 }, 10).silenceDuration, 0.7); // nothing heard ahead
    assert.equal(delay(0, 5, { autoSilence: false, silenceDuration: 2, skipSpeed: 4 }), 2);
});

test('the less video is loaded, the slower the skip', () => {
    const speedWith = (config, ahead) => silenceSettings(config, 10, 60, ahead).skipSpeed;
    assert.deepEqual([60, 30, 10, 2].map((ahead) => speedWith({}, ahead)), [16, 8, 4, 0]);
    const manual = { autoSilence: false, skipSpeed: 6 };
    assert.deepEqual([60, 30, 10, 2].map((ahead) => speedWith(manual, ahead)), [6, 6, 4, 0]);
});

test('running out of loaded video during a skip goes back to normal speed', () => {
    const skipper = new SilenceSkipper();
    const settings = { threshold: 2, silenceDuration: 0.5, skipSpeed: 8 };
    for (let t = 0; t < 2; t += TICK) skipper.step(t, 0, settings, 1);
    skipper.step(3, 0, { ...settings, skipSpeed: 0 }, 1);
    assert.ok(skipper.isSkipping && isFinite(skipper.skipSpeed) && skipper.skipSpeed > 0);
});

test('watching at 4× still skips the longer pauses', () => {
    const { rates } = play(new SilenceSkipper(), onePause(10, 40), 50, { speed: 4 });
    assert.deepEqual(rates, [8, 16]);
});

test('estimate counts how fast long pauses are really skipped', () => {
    const levels = (t) => onePause(80, 120)(t % 120);
    const skipper = new SilenceSkipper();
    const { wall } = play(skipper, levels, 2400);
    const estimate = watchTime(2400, 1, skipper.skipSpeed, skipper.ratio);
    assert.ok(skipper.skipSpeed > 8, `average ${skipper.skipSpeed}`);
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
