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

// Silence logic shared by content.js and popup.js. No DOM or chrome.* here, so
// it can be tested with: node --test

// Silence to wait for before skipping, in seconds as heard. The first keeps the short
// pauses between sentences. A pause already known to outlast it is skipped sooner.
const AUTO_SILENCE_DURATION = 0.7;
const KNOWN_SILENCE_DURATION = 0.2;
// Skip speeds, as [from this many seconds, speed]:
// - left: by silence left, when the audio ahead is known. It slows down in steps, to be
//   back at normal speed before the voice.
// - passed: by silence already passed, when it is not known. The faster it goes, the more
//   of the first word is lost, so only long pauses are worth it. There is no rewind to
//   recover that word, because every seek makes the player stutter.
// - loaded: the fastest allowed by the video already loaded. At 16× a slow download
//   empties the buffer in a moment, and the video freezes.
const BALANCED = {
    left: [[0, 0], [0.5, 4], [0.8, 8], [1.3, 16]],
    passed: [[0, 4], [4, 8], [15, 16]],
    loaded: [[0, 0], [5, 4], [20, 8], [40, 16]]
};
const SKIP_LEVELS = {
    light: { ...BALANCED, left: [[0, 0], [0.5, 4]], passed: [[0, 4]] },
    balanced: BALANCED,
    intense: {
        left: [[0, 0], [0.7, 8], [1.3, 16]],
        passed: [[0, 8], [4, 16]],
        loaded: [[0, 0], [5, 4], [10, 8], [25, 16]]
    }
};
const skipLevel = (config) => SKIP_LEVELS[config.skipLevel] ?? BALANCED;

const lookup = (table, value) => table.findLast(([from]) => value >= from)[1];

const LEVEL_BINS = 200; // 0.5% each
const LEVEL_HALF_LIFE = 90; // seconds of video after which a sample counts half
const LEVEL_WARMUP = 3; // seconds of video needed before trusting the estimate
const RATIO_PRIOR_WEIGHT = 120; // seconds the previous video's ratio is worth

// The values actually in use: automatic ones, or the user's own. `untilVoice`, if the
// audio ahead is known, tells the seconds of silence left below a given threshold.
function silenceSettings(config, autoThreshold, silentFor = 0, ahead = Infinity, untilVoice = null) {
    const manual = config.autoSilence === false;
    const threshold = manual ? config.threshold : autoThreshold ?? config.threshold;
    const level = manual ? BALANCED : skipLevel(config);
    const left = untilVoice ? untilVoice(threshold) : 0;
    // Worth skipping: after the usual delay there would still be enough left to speed up
    const isLong = silentFor + left >= AUTO_SILENCE_DURATION * (config.speed ?? 1) + level.left[1][0];
    const autoDelay = left && isLong ? KNOWN_SILENCE_DURATION : AUTO_SILENCE_DURATION;
    const autoSpeed = untilVoice ? Infinity : lookup(level.passed, silentFor);
    return {
        threshold,
        silenceDuration: manual ? config.silenceDuration : autoDelay,
        skipSpeed: Math.min(
            manual ? config.skipSpeed : autoSpeed,
            lookup(level.loaded, ahead),
            untilVoice ? lookup(level.left, left) : Infinity
        )
    };
}

// Seconds needed to watch `left` seconds of video when `ratio` of it gets skipped.
function watchTime(left, speed, skipSpeed, ratio) {
    const skipped = skipSpeed > speed ? ratio : 0;
    return left * (1 - skipped) / speed + left * skipped / skipSpeed;
}

// Seconds of video already loaded after `time`, given video.buffered.
function bufferedAhead(buffered, time) {
    for (let i = 0; i < buffered.length; i++) {
        if (buffered.start(i) <= time && time < buffered.end(i)) return buffered.end(i) - time;
    }
    return 0;
}

// Learns background noise and voice level, and puts the threshold in between.
class AutoThreshold {
    constructor() {
        this.bins = new Float64Array(LEVEL_BINS);
        this.seen = 0;
        this.value = null;
        this.sinceUpdate = 0;
    }

    add(level, seconds) {
        const bin = Math.max(0, Math.min(LEVEL_BINS - 1, Math.floor(level * 2)));
        this.bins[bin] += seconds;
        this.seen += seconds;
        this.sinceUpdate += seconds;
        if (this.sinceUpdate < 0.5 || this.seen < LEVEL_WARMUP) return;

        const decay = Math.pow(0.5, this.sinceUpdate / LEVEL_HALF_LIFE);
        for (let i = 0; i < LEVEL_BINS; i++) this.bins[i] *= decay;
        this.sinceUpdate = 0;

        const noise = this.percentile(0.05);
        const voice = this.percentile(0.95);
        this.value = noise + Math.max(2, 0.4 * (voice - noise));
    }

    percentile(p) {
        let left = p * this.bins.reduce((a, b) => a + b, 0);
        for (let i = 0; i < LEVEL_BINS; i++) {
            left -= this.bins[i];
            if (left <= 0) return i / 2;
        }
        return (LEVEL_BINS - 1) / 2;
    }
}

// Decides when to start and stop skipping.
class SilenceSkipper {
    constructor(previousRatio = 0) {
        this.auto = new AutoThreshold();
        this.previousRatio = previousRatio;
        this.watched = 0;
        this.skipped = 0;
        this.skipWall = 0; // seconds it took to go through the skipped ones
        this.lastTime = null;
        this.reset();
    }

    // Forget the current silence (seek, pause of the feature), keep what was learned.
    reset() {
        this.isSkipping = false;
        this.silenceStart = null;
        this.lastTime = null;
    }

    // Share of the video spent skipping, starting from the previous video's one.
    get ratio() {
        return (this.skipped + this.previousRatio * RATIO_PRIOR_WEIGHT) / (this.watched + RATIO_PRIOR_WEIGHT);
    }

    // Average speed of the skips so far.
    get skipSpeed() {
        return this.skipWall ? this.skipped / this.skipWall : BALANCED.passed[0][1];
    }

    // Length of the current silence, in seconds of video.
    get silentFor() {
        return this.silenceStart === null ? 0 : this.lastTime - this.silenceStart;
    }

    // Call often with the playback position and the current volume level.
    // Returns null, 'skip' or 'resume'.
    step(time, level, settings, speed) {
        const delta = this.lastTime === null ? 0 : time - this.lastTime;
        this.lastTime = time;
        // Position not moving: buffering. That silence is not in the recording.
        if (delta <= 0) return null;

        this.watched += delta;
        // Speeding up lowers the measured level, so only normal playback is learned from
        if (this.isSkipping) {
            this.skipped += delta;
            this.skipWall += delta / Math.max(settings.skipSpeed, speed);
        } else {
            this.auto.add(level, delta);
        }

        if (level <= settings.threshold) {
            if (this.silenceStart === null) this.silenceStart = time;
            if (this.isSkipping || settings.skipSpeed <= speed) return null;
            if (time - this.silenceStart > settings.silenceDuration * speed) {
                this.isSkipping = true;
                return 'skip';
            }
            return null;
        }

        this.silenceStart = null;
        if (!this.isSkipping) return null;
        this.isSkipping = false;
        return 'resume';
    }
}

if (typeof module !== 'undefined') {
    module.exports = { SKIP_LEVELS, silenceSettings, watchTime, bufferedAhead, AutoThreshold, SilenceSkipper };
}
