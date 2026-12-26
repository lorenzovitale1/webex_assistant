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

const msg = (...args) => chrome.i18n.getMessage(...args); // Safari needs it called on chrome.i18n

// Chrome fills in __MSG_name__ only in the manifest and CSS: do the same for popup.html
function translatePage() {
    const translate = (text) => text.replace(/__MSG_(\w+)__/g, (_, name) => msg(name));
    document.documentElement.lang = msg('@@ui_locale').replace('_', '-');
    for (const element of document.body.querySelectorAll('*')) {
        for (const node of [...element.attributes, ...element.childNodes]) {
            if (node.nodeType !== Node.ELEMENT_NODE && node.nodeValue.includes('__MSG_')) {
                node.nodeValue = translate(node.nodeValue);
            }
        }
    }
}
translatePage();

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const studentEmailInput = document.getElementById('student-email');
    const speedSlider = document.getElementById('speed-slider');
    const speedLabel = document.getElementById('speed-label');
    const resetBtn = document.getElementById('reset-btn');

    const silenceToggle = document.getElementById('silence-toggle');
    const autoSilenceToggle = document.getElementById('auto-silence-toggle');
    const thresholdSlider = document.getElementById('threshold-slider');
    const thresholdLabel = document.getElementById('threshold-label');
    const durationSlider = document.getElementById('duration-slider');
    const durationLabel = document.getElementById('duration-label');
    const skipSpeedSlider = document.getElementById('skip-speed-slider');
    const skipSpeedLabel = document.getElementById('skip-speed-label');
    const skipLevels = document.getElementById('skip-levels');
    const valuesBtn = document.getElementById('values-btn');

    const saveEmailBtn = document.getElementById('save-email-btn');
    const remainingTimeLabel = document.getElementById('remaining-time-label');
    const remainingTimeToggle = document.getElementById('remaining-time-toggle');

    const darkModeToggle = document.getElementById('dark-mode-toggle');
    const darkWebexToggle = document.getElementById('dark-webex-toggle');
    const darkRecmanToggle = document.getElementById('dark-recman-toggle');
    const info = document.getElementById('info');

    let cachedDuration = 0;
    let cachedCurrentTime = 0;
    let cachedAutoThreshold = null;
    let cachedSilenceRatio = 0;
    let cachedSkipSpeed = 4;
    let now = { level: 0, silentFor: 0, speedNow: null }; // what the page is doing right now

    let isSavingEmail = false;
    const originalSaveIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>`;
    const successSaveIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

    // Helper: format seconds into HH:MM:SS
    const formatTime = (totalSeconds) => {
        if (!totalSeconds || !isFinite(totalSeconds) || totalSeconds < 0) return "--:--:--";
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = Math.floor(totalSeconds % 60);
        if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const levels = {
        light: ['levelLight', 'levelLightNote'],
        balanced: ['levelBalanced', 'levelBalancedNote'],
        intense: ['levelIntense', 'levelIntenseNote']
    };
    const levelInUse = () => config.skipLevel in levels ? config.skipLevel : 'balanced';

    // Default config
    let config = {
        studentEmail: "",
        speed: 1.0,
        silenceSkip: false,
        autoSilence: true,
        skipLevel: 'balanced',
        showRemainingTime: true,
        darkMode: false,
        darkModeWebex: true,
        darkModeRecMan: true,
        threshold: 2.0,
        silenceDuration: 1.0,
        skipSpeed: 4.0
    };

    // On load, retrieve global state from storage
    chrome.storage.local.get(['config'], (result) => {
        if (result.config) {
            config = { ...config, ...result.config };
        }
        updateUI(config);
    });

    // If value changes elsewhere (e.g. player click), update popup live
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.config) {
            config = { ...config, ...changes.config.newValue };
            updateUI(config);
        }
    });

    const setSlider = (slider, label, value, text) => {
        slider.value = value;
        slider.style.setProperty('--fill', (slider.value - slider.min) / (slider.max - slider.min) * 100 + '%');
        label.textContent = text;
    };

    // While dragging the decimals are fixed, or the text would move at every step
    const times = (slider, value, decimals) =>
        (slider.matches(':active') ? Number(value).toFixed(decimals) : parseFloat(value)) + '×';

    const updateUI = (state) => {
        if (document.activeElement !== studentEmailInput) {
            studentEmailInput.value = state.studentEmail || "";
        }
        
        if (isSavingEmail) {
            saveEmailBtn.style.display = 'flex';
        } else if (studentEmailInput.value.trim() !== (state.studentEmail || "")) {
            saveEmailBtn.style.display = 'flex';
        } else {
            saveEmailBtn.style.display = 'none';
        }

        setSlider(speedSlider, speedLabel, state.speed, times(speedSlider, state.speed, 2));

        silenceToggle.checked = state.silenceSkip || false;
        remainingTimeToggle.checked = state.showRemainingTime !== false;

        darkModeToggle.checked = state.darkMode || false;
        darkWebexToggle.checked = state.darkModeWebex !== false;
        darkRecmanToggle.checked = state.darkModeRecMan !== false;

        autoSilenceToggle.checked = state.autoSilence !== false;
        updateSilenceSliders();

        // One-line status under each tile's name
        const setNote = (id, text) => { document.getElementById(id).textContent = text; };
        setNote('silence-note', !state.silenceSkip ? msg('skipOff') :
            state.autoSilence === false ? msg('manualValues') : `${msg('automatic')} · ${msg(levels[levelInUse()][0])}`);
        setNote('time-note', msg(state.showRemainingTime !== false ? 'timeShown' : 'timeHidden'));
        setNote('dark-note', msg(state.darkMode ? 'darkOn' : 'darkOff'));
        setNote('login-note', msg(state.studentEmail ? 'loginOn' : 'addEmail'));
        document.getElementById('login-tile').classList.toggle('on', Boolean(state.studentEmail));

        updateRemainingTimeLabel();
        applyPopupDarkMode(state.darkMode || false);
    };

    const applyPopupDarkMode = (enabled) => {
        if (enabled) {
            document.body.classList.add('dark');
        } else {
            document.body.classList.remove('dark');
        }
    };

    // Always the same number of digits (9.8, 21), so nothing moves as the value changes
    const steady = (value, decimals = 1) => value.toFixed(value >= 9.95 ? decimals - 1 : decimals);
    let volumeText = steady(0);
    let volumeTextAt = 0;

    // A bar filled up to `value` out of `max`, with an optional mark at `limit`
    const setMeter = (id, max, value, text, limit, limitText = '') => {
        const number = document.getElementById(id);
        const { style } = number.parentElement;
        number.textContent = text;
        number.nextElementSibling.textContent = limitText;
        style.setProperty('--fill', Math.min(1, value / max) * 100 + '%');
        if (limit !== undefined) style.setProperty('--mark', Math.min(1, limit / max) * 100 + '%');
    };

    // Sliders for the manual values, cards and read-only meters for the automatic ones.
    // The sliders follow the automatic values too: going manual starts from there.
    const updateSilenceSliders = () => {
        const { threshold, silenceDuration, skipSpeed } = silenceSettings(config, cachedAutoThreshold);
        const thresholdText = parseFloat(threshold).toFixed(1) + '%';
        const durationText = parseFloat(silenceDuration).toFixed(1) + ' s';
        setSlider(thresholdSlider, thresholdLabel, threshold, thresholdText);
        setSlider(durationSlider, durationLabel, silenceDuration, durationText);
        setSlider(skipSpeedSlider, skipSpeedLabel, skipSpeed, times(skipSpeedSlider, skipSpeed, 1));

        const speedNow = now.speedNow ?? config.speed;
        const skipDelay = now.skipDelay ?? silenceDuration;
        // The bar follows the voice, the number only four times a second to stay readable
        if (performance.now() - volumeTextAt > 250) {
            volumeText = steady(now.level);
            volumeTextAt = performance.now();
        }
        setMeter('volume-now', thresholdSlider.max, now.level, volumeText, threshold, ' / ' + thresholdText);
        setMeter('silence-now', 1, now.silentFor, steady(now.silentFor), skipDelay, ` / ${skipDelay.toFixed(1)} s`);
        setMeter('speed-now', skipSpeedSlider.max, speedNow,
            steady(speedNow, Number.isInteger(+(config.speed * 10).toFixed(3)) ? 1 : 2) + '×');

        const manual = config.autoSilence === false;
        document.getElementById('manual-options').hidden = !manual;
        document.getElementById('auto-options').hidden = manual;
        document.getElementById('level-note').textContent = msg(levels[levelInUse()][1]);
        skipLevels.querySelector(`[value="${levelInUse()}"]`).checked = true;
    };

    const updateRemainingTimeLabel = () => {
        if (cachedDuration > 0) {
            const timeLeft = cachedDuration - cachedCurrentTime;
            const projectedTimeLeft = watchTime(timeLeft, parseFloat(speedSlider.value), cachedSkipSpeed, cachedSilenceRatio);
            remainingTimeLabel.textContent = formatTime(projectedTimeLeft);
        } else {
            remainingTimeLabel.textContent = "--:--";
        }
    };

    // Send parameters and save to storage
    // Helper to save a validated partial state
    const saveState = (newState) => {
        config = { ...config, ...newState };
        // Always read toggle states for safety (they are booleans)
        config.silenceSkip = silenceToggle.checked;
        config.autoSilence = autoSilenceToggle.checked;
        config.showRemainingTime = remainingTimeToggle.checked;
        config.darkMode = darkModeToggle.checked;
        config.darkModeWebex = darkWebexToggle.checked;
        config.darkModeRecMan = darkRecmanToggle.checked;
        // Do not overwrite email here unless explicitly requested

        chrome.storage.local.set({ config: config });
        updateUI(config);
    };

    // Email visual feedback and button visibility
    const checkEmailChange = () => {
        if (studentEmailInput.value.trim() !== (config.studentEmail || "")) {
            isSavingEmail = false;
            saveEmailBtn.style.display = 'flex';
            saveEmailBtn.style.opacity = '1';
            saveEmailBtn.innerHTML = originalSaveIcon;
            saveEmailBtn.style.color = '';
        } else {
            if (!isSavingEmail) {
                saveEmailBtn.style.display = 'none';
            }
        }
    };

    const handleEmailSave = () => {
        if (studentEmailInput.value.trim() === (config.studentEmail || "")) return;
        
        isSavingEmail = true;
        saveEmailBtn.innerHTML = successSaveIcon;
        saveEmailBtn.style.color = 'var(--accent)';
        saveEmailBtn.style.display = 'flex';
        
        saveState({ studentEmail: studentEmailInput.value.trim() });
        
        // Aspetta 1.2 secondi, poi avvia il fade out
        setTimeout(() => {
            if (isSavingEmail) {
                saveEmailBtn.style.opacity = '0';
                
                // Once the opacity has reached 0 (300ms), hide and reset
                setTimeout(() => {
                    if (isSavingEmail) {
                        isSavingEmail = false;
                        saveEmailBtn.style.display = 'none';
                        saveEmailBtn.style.opacity = '1';
                        saveEmailBtn.innerHTML = originalSaveIcon;
                        saveEmailBtn.style.color = '';
                    }
                }, 300);
            }
        }, 1200);
    };

    // Email Listeners
    saveEmailBtn.addEventListener('click', handleEmailSave);
    studentEmailInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleEmailSave();
            e.target.blur();
        }
    });
    studentEmailInput.addEventListener('blur', handleEmailSave);
    studentEmailInput.addEventListener('input', checkEmailChange);

    // Helper for blur on Enter (forces change event visually for various text fields)
    const blurOnEnter = (e) => { if (e.key === 'Enter') e.target.blur(); };

    // Slider Listeners (Update in real time)
    speedSlider.addEventListener('input', (e) => saveState({ speed: parseFloat(e.target.value) }));

    for (const slider of [speedSlider, skipSpeedSlider]) slider.addEventListener('change', () => updateUI(config));

    // Going manual starts from the values on screen, i.e. the automatic ones
    const saveSilenceValues = () => saveState({
        threshold: parseFloat(thresholdSlider.value),
        silenceDuration: parseFloat(durationSlider.value),
        skipSpeed: parseFloat(skipSpeedSlider.value)
    });
    for (const slider of [thresholdSlider, durationSlider, skipSpeedSlider]) {
        slider.addEventListener('input', saveSilenceValues);
    }
    autoSilenceToggle.addEventListener('change', saveSilenceValues);
    skipLevels.addEventListener('change', (e) => saveState({ skipLevel: e.target.value }));

    // Toggle Listeners
    silenceToggle.addEventListener('change', () => saveState({}));
    remainingTimeToggle.addEventListener('change', () => saveState({}));
    darkModeToggle.addEventListener('change', () => saveState({}));
    darkWebexToggle.addEventListener('change', () => saveState({}));
    darkRecmanToggle.addEventListener('change', () => saveState({}));

    valuesBtn.addEventListener('click', () => {
        const values = document.getElementById('values-now');
        values.hidden = !values.hidden;
        valuesBtn.setAttribute('aria-expanded', !values.hidden);
    });

    // Tile options: one panel open at a time
    const expanders = document.querySelectorAll('.tiles [aria-controls]');
    for (const button of expanders) {
        button.addEventListener('click', () => {
            const opening = button.getAttribute('aria-expanded') === 'false';
            for (const other of expanders) {
                const open = opening && other === button;
                other.setAttribute('aria-expanded', open);
                document.getElementById(other.getAttribute('aria-controls')).hidden = !open;
            }
        });
    }

    // Info
    document.getElementById('version').textContent = msg('version') + ' ' + chrome.runtime.getManifest().version;
    document.getElementById('info-btn').addEventListener('click', () => info.showModal());
    document.getElementById('info-close').addEventListener('click', () => info.close());
    info.addEventListener('click', (e) => { if (e.target === info) info.close(); }); // click outside

    resetBtn.addEventListener('click', () => {
        saveState({ speed: 1.0 });
    });

    // Function to request video data from the page
    const requestVideoState = () => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, { command: "getVideoState" }, (response) => {
                    void chrome.runtime.lastError; // no video in this tab: nothing to show
                    if (response && response.duration) {
                        cachedDuration = response.duration;
                        cachedCurrentTime = response.currentTime;
                        cachedAutoThreshold = response.autoThreshold;
                        cachedSilenceRatio = response.silenceRatio;
                        cachedSkipSpeed = response.skipSpeed;
                        now = response;
                        updateSilenceSliders();
                        updateRemainingTimeLabel();
                    }
                });
            }
        });
    };

    // Request data immediately
    requestVideoState();

    // Set interval to update data in real time as long as the popup is open
    // Often enough to see a skip slow down, which takes about 0.2 s
    setInterval(requestVideoState, 50);
});
