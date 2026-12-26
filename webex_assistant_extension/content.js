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

let config = {
    studentEmail: "",
    speed: 1.0,
    silenceSkip: false,
    autoSilence: true,
    skipLevel: 'balanced',
    showRemainingTime: true,
    darkMode: false,
    threshold: 2.0,
    silenceDuration: 1.0,
    skipSpeed: 4.0,
    darkModeWebex: true,
    darkModeRecMan: true
};

// --- DARK MODE ---
const DARK_MODE_STYLE_ID = '__polimi-dark-style';
const DARK_MODE_CLASS = '__polimi-dark';

function injectDarkModeStyle() {
    if (document.getElementById(DARK_MODE_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DARK_MODE_STYLE_ID;
    style.textContent = `
        /* === POLIMI DARK MODE === */
        html.${DARK_MODE_CLASS} {
            filter: invert(1) hue-rotate(180deg) !important;
            background-color: #111 !important;
        }

        /* Re-invert: video and canvas (they must be shown as they are) */
        html.${DARK_MODE_CLASS} video,
        html.${DARK_MODE_CLASS} canvas {
            filter: invert(1) hue-rotate(180deg) !important;
        }

        /* Re-invert: Webex player wrapper (vjs + wxp) */
        html.${DARK_MODE_CLASS} .vjs-tech,
        html.${DARK_MODE_CLASS} .wxp-video-wrapper video,
        html.${DARK_MODE_CLASS} .vjs-poster {
            filter: invert(1) hue-rotate(180deg) !important;
        }

        /* Re-invert: thumbnails on the video bar (they use background-image on div, not <img>)
           .vjs-thumbnails-tooltip-img = classic Webex hover thumbnail
           .wxp-progress-bar-tip-img   = wxp player hover thumbnail */
        html.${DARK_MODE_CLASS} .vjs-thumbnails-tooltip-img,
        html.${DARK_MODE_CLASS} .wxp-progress-bar-tip-img {
            filter: invert(1) hue-rotate(180deg) !important;
        }

        /* Re-invert: thumbnails, previews, and cover images */
        html.${DARK_MODE_CLASS} img {
            filter: invert(1) hue-rotate(180deg) !important;
        }


        /* FIX Polimi logo (PNG with transparent background):
           DO NOT re-invert: let the html invert transform it
           from dark logo -> light logo on dark background (desired effect) */
        html.${DARK_MODE_CLASS} img.logo-polimi,
        html.${DARK_MODE_CLASS} img[alt="logo-polimi"] {
            filter: none !important;
            background-color: transparent !important;
        }

        /* FIX RecMan - Toolbar: the explicit background becomes black after inversion.
           Set #c8c8c8 in CSS -> after html inversion it appears as ~#373737 (dark gray) */
        html.${DARK_MODE_CLASS} .addons-toolBar-css,
        html.${DARK_MODE_CLASS} .ui-widget-header {
            background-color: #c8c8c8 !important;
        }

        /* FIX RecMan - Alternating rows .pari: light gray -> almost black after inversion.
           Set #d8d8d8 in CSS -> after inversion it appears as ~#272727 (distinguishable from pure black) */
        html.${DARK_MODE_CLASS} tr.pari {
            background-color: #d8d8d8 !important;
        }

        /* FIX Full-Screen: The full-screen layer (top layer) DOES NOT inherit the filter: invert of the HTML tag.
           If we don't remove our re-inverts, they will apply on their own, inverting the video and thumbnails! */
        html.${DARK_MODE_CLASS} *:fullscreen,
        html.${DARK_MODE_CLASS} *:fullscreen video,
        html.${DARK_MODE_CLASS} *:fullscreen canvas,
        html.${DARK_MODE_CLASS} *:fullscreen .vjs-tech,
        html.${DARK_MODE_CLASS} *:fullscreen .wxp-video-wrapper video,
        html.${DARK_MODE_CLASS} *:fullscreen .vjs-poster,
        html.${DARK_MODE_CLASS} *:fullscreen .vjs-thumbnails-tooltip-img,
        html.${DARK_MODE_CLASS} *:fullscreen .wxp-progress-bar-tip-img,
        html.${DARK_MODE_CLASS} *:fullscreen img,
        
        html.${DARK_MODE_CLASS} *:-webkit-full-screen,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen video,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen canvas,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen .vjs-tech,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen .wxp-video-wrapper video,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen .vjs-poster,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen .vjs-thumbnails-tooltip-img,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen .wxp-progress-bar-tip-img,
        html.${DARK_MODE_CLASS} *:-webkit-full-screen img {
            filter: none !important;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
}

function applyDarkMode(enabled) {
    // Do not apply dark mode to login pages (already natively dark)
    if (window.location.hostname.includes("idbroker") || document.title.includes("Accedi - Webex")) {
        document.documentElement.classList.remove(DARK_MODE_CLASS);
        return;
    }

    injectDarkModeStyle();
    
    let isDomainEnabled = true;
    const host = window.location.hostname;
    
    if (host.includes("webex.com")) {
        isDomainEnabled = config.darkModeWebex !== false;
    } else if (host.includes("sharepoint.com")) {
        isDomainEnabled = false;
    } else if (host.includes("ceda.polimi.it")) {
        isDomainEnabled = config.darkModeRecMan !== false;
    }

    if (enabled && isDomainEnabled) {
        document.documentElement.classList.add(DARK_MODE_CLASS);
    } else {
        document.documentElement.classList.remove(DARK_MODE_CLASS);
    }
}
// --- END DARK MODE ---

let audioCtx = null;
let analyser = null;
let source = null;
let audioTicker = null;
let isAudioConnected = false;
let skipper = new SilenceSkipper();
let lastScale = null; // what the levels depend on: the player's volume, or none if heard ahead
let lastLevel = 0; // volume heard now, for the popup
let lastRatio = 0; // share of silence in the last video, first guess for the next one
window._polimiVideoSpeedExpected = null;

if (window.location.hostname.includes("idbroker") || document.title.includes("Accedi - Webex")) {
    handleSSOLogin();
} else {
    handleVideoPlayer();
}

// Read and apply dark mode immediately (even on pages without video, e.g. RecMan)
chrome.storage.local.get(['config'], (result) => {
    if (result.config?.darkMode) {
        applyDarkMode(true);
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.command === "getVideoState") {
        if (currentVideo) {
            sendResponse({
                duration: currentVideo.duration,
                currentTime: currentVideo.currentTime,
                autoThreshold: skipper.auto.value,
                silenceRatio: silenceRatio(),
                skipSpeed: averageSkipSpeed(),
                level: currentVideo.paused ? 0 : lastLevel,
                silentFor: skipper.silentFor / config.speed, // as heard, like the skip delay
                skipDelay: currentSettings().silenceDuration,
                speedNow: currentVideo.playbackRate
            });
        }
        // No answer from frames without a video: the first answer is the one the popup gets
    }
});

function handleSSOLogin() {
    chrome.storage.local.get(['config'], (result) => {
        const studentEmail = result.config?.studentEmail;
        if (!studentEmail) return;

        let attempts = 0;
        const attemptLogin = setInterval(() => {
            attempts++;
            const emailInput = document.getElementById('IDToken1');
            const submitBtn = document.getElementById('IDButton2');
            if (emailInput && submitBtn) {
                clearInterval(attemptLogin);
                emailInput.value = studentEmail;
                emailInput.dispatchEvent(new Event('input', { bubbles: true }));
                emailInput.dispatchEvent(new Event('blur', { bubbles: true }));
                submitBtn.disabled = false;

                // The page might call processForm if we submit
                if (typeof window.processForm === 'function') {
                    window.processForm();
                } else {
                    submitBtn.click();
                }
            } else if (attempts > 30) {
                clearInterval(attemptLogin);
            }
        }, 300);
    });
}

let currentVideo = null;

function handleVideoPlayer() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.config) {
            config = { ...config, ...changes.config.newValue };
            if (currentVideo) applyConfig(currentVideo);
            // Update dark mode in real time
            applyDarkMode(config.darkMode || false);
        }
    });

    chrome.storage.local.get(['config', 'silenceRatio'], (result) => {
        if (result.config) {
            config = { ...config, ...result.config };
        }
        lastRatio = result.silenceRatio || 0;
        applyDarkMode(config.darkMode || false);

        setInterval(() => {
            let video = null;
            let maxArea = -1;
            // Search for the video with the largest physical dimension to avoid fake videos, backgrounds or thumbnails
            for (const v of document.querySelectorAll('video')) {
                const area = v.offsetWidth * v.offsetHeight;
                if (area > maxArea) {
                    maxArea = area;
                    video = v;
                }
            }

            if (video && video !== currentVideo) {
                currentVideo = video;

                // Clear old audio context if video changes
                if (audioCtx) {
                    audioCtx.close().catch(console.error);
                    audioCtx = null;
                    analyser = null;
                    source = null;
                    audioTicker = null;
                    isAudioConnected = false;
                }
                stopAudioMonitoring();
                skipper = new SilenceSkipper(lastRatio);
                applyConfig(video);
            }
        }, 1000);
    });
}

function applyConfig(video) {
    if (!video) return;

    if (config.silenceSkip) {
        setupAudioMonitoring(video);
    } else {
        stopAudioMonitoring();
    }

    setActualSpeed(video, targetSpeed());

    // Ratechange interceptor in case players (Webex/Sharepoint) force different speeds
    if (!video.dataset.hasRateListener) {
        video.addEventListener('ratechange', function () {
            // Avoid conflicts if the player (e.g. Shaka) is buffering or stopped
            if (video.playbackRate === 0 || video.readyState < 3) return;

            // If the user just clicked a native speed, allow the change
            if (window._polimiVideoSpeedExpected && Math.abs(video.playbackRate - window._polimiVideoSpeedExpected) < 0.05) {
                return;
            }

            if (Math.abs(video.playbackRate - targetSpeed()) > 0.05) {
                video.playbackRate = targetSpeed();
            }
        });
        video.dataset.hasRateListener = 'true';
    }

    // Keep the remaining time in the player up to date
    if (!video.dataset.hasTimeListener) {
        video.addEventListener('timeupdate', () => updateTimePill(video));
        video.dataset.hasTimeListener = 'true';
    }
    updateTimePill(video);
}

function updateTimePill(video) {
    if (video !== currentVideo) return;
    const timeLeft = video.duration - video.currentTime;
    if (config.showRemainingTime === false || !isFinite(timeLeft)) {
        hideTimePill();
        return;
    }
    if (timeLeft <= 0) return;

    const projectedLeft = watchTime(timeLeft, config.speed, averageSkipSpeed(), silenceRatio());
    showTimePill(projectedLeft, timeLeft / config.speed - projectedLeft, skipper.isSkipping);
}

function formatTimeContent(totalSeconds) {
    if (!totalSeconds || !isFinite(totalSeconds) || totalSeconds < 0) return "--:--:--";
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = Math.floor(totalSeconds % 60);
    if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// The timeline of the audio already loaded. Some players put the address in a <source>.
function loadedAudio() {
    return audioTimelines.get(currentVideo.src || currentVideo.currentSrc);
}

// The timeline of the audio already loaded, if it covers the current position
function audioAhead() {
    const timeline = loadedAudio();
    return timeline?.levelAt(currentVideo.currentTime) === undefined ? null : timeline;
}

function currentSettings() {
    const time = currentVideo.currentTime;
    const timeline = audioAhead();
    return silenceSettings(config, skipper.auto.value, skipper.silentFor, bufferedAhead(currentVideo.buffered, time),
        timeline && ((threshold) => timeline.untilVoice(time, threshold)));
}

function targetSpeed() {
    return skipper.isSkipping ? Math.max(currentSettings().skipSpeed, config.speed) : config.speed;
}

// How fast silences go by on average, for the time estimate
function averageSkipSpeed() {
    return config.autoSilence === false ? config.skipSpeed : skipper.skipSpeed;
}

function silenceRatio() {
    const canSkip = isAudioConnected && (!IS_SAFARI || loadedAudio());
    return config.silenceSkip && canSkip ? skipper.ratio : 0;
}

function setActualSpeed(video, speed) {
    video.playbackRate = speed;

    // Visually update native player if present
    const webexSpeedBtn = document.querySelector('.wxp-playback-rate-button');
    if (webexSpeedBtn) {
        webexSpeedBtn.textContent = parseFloat(speed).toFixed(2) + 'X';
    }
    const vjsSpeedValue = document.querySelector('.vjs-playback-rate-value');
    if (vjsSpeedValue) {
        vjsSpeedValue.textContent = parseFloat(speed).toFixed(2) + 'X';
    }
}

function setupAudioMonitoring(video) {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }

    // Connecting createMediaElementSource to a 'suspended' AudioContext freezes videos on Chrome/Sharepoint.
    // We wait for the context to be 'running' (after user interaction).
    const tryConnect = () => {
        if (!video || isAudioConnected) return;
        if (audioCtx.state !== 'running') {
            audioCtx.resume().then(() => {
                if (audioCtx.state === 'running') connectNodes(video);
            }).catch(e => console.log("Webex Assistant: Waiting for user interaction for audio"));
            return;
        }
        connectNodes(video);
    };

    if (audioCtx.state === 'running') {
        tryConnect();
    } else {
        const userGestureEvents = ['click', 'keydown', 'play', 'touchstart'];
        const gestureHandler = () => {
            audioCtx.resume().then(() => {
                if (!isAudioConnected) tryConnect();
                userGestureEvents.forEach(e => document.removeEventListener(e, gestureHandler, true));
                video.removeEventListener('play', gestureHandler);
            }).catch(e => { });
        };
        userGestureEvents.forEach(e => document.addEventListener(e, gestureHandler, true));
        video.addEventListener('play', gestureHandler);
        tryConnect();
    }
}

function connectNodes(video) {
    if (isAudioConnected) return;
    try {
        if (IS_SAFARI) {
            // Safari gives no sound here for what players stream, only zeros that would all
            // pass for silence, and stutters on the rest. Only the audio heard ahead is used:
            // the video keeps its own sound, and this silent source just drives the clock.
            source = audioCtx.createConstantSource();
            source.offset.value = 0;
            source.start();
        } else {
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.1; // Makes the graph reactive

            source = audioCtx.createMediaElementSource(video);
            source.connect(analyser);
            analyser.connect(audioCtx.destination);
        }

        // Clocked by the audio itself: requestAnimationFrame and timers stop or slow
        // down when the tab is in background, leaving the video stuck at skip speed.
        // Deprecated, but AudioWorklet needs a separate module that page CSPs may block.
        audioTicker = audioCtx.createScriptProcessor(512, 1, 1);
        audioTicker.onaudioprocess = () => monitorAudio(video);
        (analyser ?? source).connect(audioTicker);
        audioTicker.connect(audioCtx.destination);
        isAudioConnected = true;
        console.log("Polimi Webex Assistant: Silence Skipper Started.");
    } catch (e) {
        console.error("Polimi Webex Assistant: Web Audio setup error", e);
    }
}

function stopAudioMonitoring() {
    skipper.reset();
}

function currentLevel() {
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);

    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
    }
    let average = sum / dataArray.length;
    // Slightly amplify the signal to make it more readable in Sharepoint videos that have low volume
    return (average / 255) * 100 * 1.5;
}

function monitorAudio(video) {
    if (!config.silenceSkip || !isAudioConnected || video.paused) return;

    if (video.seeking) {
        // The user moved elsewhere: what we knew about the current silence is void
        cancelSkip(video);
        return;
    }

    // The audio being played follows the player's volume, so levels change with it.
    // The one heard ahead does not, and works even with the volume off.
    const timeline = audioAhead();
    if (IS_SAFARI && !timeline) {
        // Nothing to listen to: better not to skip than to skip the voice
        lastLevel = 0;
        cancelSkip(video);
        return;
    }
    const scale = timeline ?? (video.muted ? 0 : video.volume);
    if (scale !== lastScale) {
        lastScale = scale;
        skipper.auto = timeline?.auto ?? new AutoThreshold();
    }
    if (scale === 0) {
        cancelSkip(video);
        return;
    }

    const watchedBefore = skipper.watched;
    lastLevel = timeline?.levelAt(video.currentTime) ?? currentLevel();
    const action = skipper.step(video.currentTime, lastLevel, currentSettings(), config.speed);

    // During a skip the speed follows the length of the pause and the loaded video
    if (action || (skipper.isSkipping && video.playbackRate !== targetSpeed())) {
        setActualSpeed(video, targetSpeed());
        updateTimePill(video);
    }

    // Remember the ratio every 30 seconds of video
    if (Math.floor(skipper.watched / 30) > Math.floor(watchedBefore / 30)) {
        lastRatio = skipper.ratio;
        chrome.storage.local.set({ silenceRatio: lastRatio });
    }
}

function cancelSkip(video) {
    const wasSkipping = skipper.isSkipping;
    skipper.reset();
    if (wasSkipping) {
        setActualSpeed(video, config.speed);
        updateTimePill(video);
    }
}

// Intercept user clicks on native player speed options
document.addEventListener('click', function(e) {
    if (!e.isTrusted) return;

    // Added generic roles used by Fluent UI (SharePoint) like [role="menuitemradio"] etc.
    let el = e.target.closest('li, button, div.vjs-menu-item, [role="menuitem"], [role="menuitemradio"], [role="option"]');
    if (!el) return;

    // Ignore main buttons (e.g. comboboxes that open the menu)
    if (el.hasAttribute('aria-expanded') || el.getAttribute('role') === 'combobox') return;

    // Ignore non-speed control buttons (like forward/rewind 10 seconds)
    const title = (el.getAttribute('title') || '').toLowerCase();
    const originalText = (el.innerText || el.textContent || "").toLowerCase();
    if (title.includes('forward') || title.includes('rewind') || 
        originalText.includes('forward') || originalText.includes('rewind') || originalText.includes('second')) {
        return;
    }

    let newSpeed = null;

    if (el.hasAttribute('data-rate')) {
        newSpeed = parseFloat(el.getAttribute('data-rate'));
    } else {
        // Remove whitespace, line breaks or icons (e.g. checkmarks "✓ 1.5x") extracting only the number
        let text = originalText.replace(/[^0-9\.x]/g, '');
        let match = text.match(/^([0-9]+(?:\.[0-9]+)?)x?$/);
        if (match) {
            newSpeed = parseFloat(match[1]);
        }
    }

    if (newSpeed && !isNaN(newSpeed) && newSpeed !== config.speed && newSpeed > 0 && newSpeed <= 10) {
        window._polimiVideoSpeedExpected = newSpeed;
        console.log("Webex Assistant: Detected speed change from native menu to: " + newSpeed);
        chrome.storage.local.get(['config'], (result) => {
            const currentConfig = result.config || config;
            currentConfig.speed = newSpeed;
            chrome.storage.local.set({ config: currentConfig });
        });
    }
}, true);
