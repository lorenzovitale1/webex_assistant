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

const AUTO_SILENCE_DURATION = 0.7; // seconds
const AUTO_SKIP_SPEED = 8;

const RESUME_MARGIN = 0.3; // seconds of silence left before the voice comes back
const AUDIO_LAG = 0.05; // seconds between the audio being analysed and video.currentTime

const LEVEL_BINS = 200; // 0.5% each
const LEVEL_HALF_LIFE = 90; // seconds of video after which a sample counts half
const LEVEL_WARMUP = 3; // seconds of video needed before trusting the estimate
const RATIO_PRIOR_WEIGHT = 120; // seconds the previous video's ratio is worth

// The values actually in use: automatic ones, or the user's own.
function silenceSettings(config, autoThreshold) {
    if (config.autoSilence === false) {
        return {
            threshold: config.threshold,
            silenceDuration: config.silenceDuration,
            skipSpeed: config.skipSpeed
        };
    }
    return {
        threshold: autoThreshold ?? config.threshold,
        silenceDuration: AUTO_SILENCE_DURATION,
        skipSpeed: AUTO_SKIP_SPEED
    };
}

// Seconds needed to watch `left` seconds of video when `ratio` of it gets skipped.
function watchTime(left, speed, skipSpeed, ratio) {
    const skipped = skipSpeed > speed ? ratio : 0;
    return left * (1 - skipped) / speed + left * skipped / skipSpeed;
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

// Decides when to start skipping and where to resume.
class SilenceSkipper {
    constructor(previousRatio = 0) {
        this.auto = new AutoThreshold();
        this.previousRatio = previousRatio;
        this.watched = 0;
        this.skipped = 0;
        this.lastTime = null;
        this.reset();
    }

    // Forget the current silence (seek, pause of the feature), keep what was learned.
    reset() {
        this.isSkipping = false;
        this.silenceStart = null;
        this.lastSilent = null;
        this.lastTime = null;
        this.replayFrom = this.replayTo = -1;
    }

    // Share of the video spent skipping, starting from the previous video's one.
    get ratio() {
        return (this.skipped + this.previousRatio * RATIO_PRIOR_WEIGHT) / (this.watched + RATIO_PRIOR_WEIGHT);
    }

    // Call often with the playback position and the current volume level.
    // Returns null, { type: 'skip' } or { type: 'resume', at: seconds }.
    step(time, level, settings, speed) {
        const delta = this.lastTime === null ? 0 : time - this.lastTime;
        this.lastTime = time;
        // Position not moving: buffering. That silence is not in the recording.
        if (delta <= 0) return null;

        this.watched += delta;
        // Speeding up lowers the measured level, so only normal playback is learned from
        if (this.isSkipping) this.skipped += delta;
        else this.auto.add(level, delta);

        if (level <= settings.threshold) {
            this.lastSilent = time;
            if (this.silenceStart === null) this.silenceStart = time;
            if (this.isSkipping || settings.skipSpeed <= speed) return null;
            // A sound already played back once must not trigger a second rewind.
            if (time >= this.replayFrom && time <= this.replayTo) return null;
            if (time - this.silenceStart > settings.silenceDuration * speed) {
                this.isSkipping = true;
                this.skipStart = time;
                return { type: 'skip' };
            }
            return null;
        }

        this.silenceStart = null;
        if (!this.isSkipping) return null;

        // Voice is back, but at this speed part of it is already gone: go back to
        // just before the last moment known to be silent.
        const margin = RESUME_MARGIN + settings.skipSpeed * AUDIO_LAG;
        const at = Math.max(this.skipStart, (this.lastSilent ?? this.skipStart) - margin);
        this.isSkipping = false;
        this.skipped -= time - at;
        this.watched -= time - at;
        this.replayFrom = at;
        this.replayTo = time;
        this.lastTime = null;
        return { type: 'resume', at };
    }
}

if (typeof module !== 'undefined') {
    module.exports = { silenceSettings, watchTime, AutoThreshold, SilenceSkipper };
}
