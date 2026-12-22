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

// The remaining time shown inside the player's own control bar.

const PILL_STYLE = `
    #polimi-time-pill {
        --glass: rgba(255, 255, 255, .3);
        --edge: rgba(255, 255, 255, .45);
        --skip: rgba(38, 86, 224, .82);
        --skip-text: #fff;
        display: inline-grid;
        align-items: center;
        vertical-align: text-bottom;
        box-sizing: border-box;
        height: 26px;
        /* Counts as one line of text (14px) in the layout, so it can't push the player's time up */
        margin: -6px 0 -6px 10px;
        align-self: center;
        flex: none;
        padding: 0 10px;
        border-radius: 13px;
        /* Light glass. The text keeps the bar's color: white on dark, dark on light */
        color: inherit;
        background: var(--glass);
        border: 1px solid var(--edge);
        -webkit-backdrop-filter: blur(12px) saturate(1.6);
        backdrop-filter: blur(12px) saturate(1.6);
        font: 500 14px/1 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
        letter-spacing: normal;
        text-shadow: none;
        white-space: nowrap;
        cursor: default;
        pointer-events: auto;
        transition: background-color .2s, color .2s;
    }
    /* Our dark mode inverts the whole page, except in full screen: these look the same once inverted */
    html.__polimi-dark #polimi-time-pill:not(:fullscreen *) {
        --glass: rgba(0, 0, 0, .3);
        --edge: rgba(0, 0, 0, .45);
        --skip: rgba(122, 170, 255, .82);
        --skip-text: #000;
    }
    #polimi-time-pill > .state {
        grid-area: 1 / 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: opacity .2s;
    }
    #polimi-time-pill b { font-weight: 700; font-variant-numeric: tabular-nums; }
    #polimi-time-pill img { display: block; width: 16px; height: 16px; }
    #polimi-time-pill .skipping { opacity: 0; }
    /* The delay keeps very short pauses from flashing */
    #polimi-time-pill.skip {
        color: var(--skip-text);
        background-color: var(--skip);
        transition-delay: .3s;
    }
    #polimi-time-pill.skip > .state { opacity: 0; transition-delay: .3s; }
    #polimi-time-pill.skip > .skipping { opacity: 1; }
    #polimi-time-details {
        position: fixed;
        inset: auto;
        box-sizing: border-box;
        width: 230px;
        margin: 0;
        padding: 4px 14px;
        border: 1px solid #fff;
        border-radius: 16px;
        color: #0f1b33;
        background: rgba(255, 255, 255, .88);
        -webkit-backdrop-filter: blur(20px);
        backdrop-filter: blur(20px);
        box-shadow: 0 10px 30px rgba(10, 25, 70, .28);
        pointer-events: none;
    }
    #polimi-time-details > div {
        display: flex;
        justify-content: space-between;
        padding: 9px 0;
        color: #56637d;
    }
    #polimi-time-details > div + div { border-top: 1px solid rgba(15, 27, 51, .1); }
    #polimi-time-details > div[hidden] { display: none; }
    #polimi-time-details b { color: #0f1b33; }
    @media (prefers-reduced-motion: reduce) {
        #polimi-time-pill, #polimi-time-pill > .state { transition: none; }
    }
`;

let timePill = null;
let lastPlacement = 0;

function buildTimePill() {
    const add = (parent, tag, props = {}) => {
        const element = Object.assign(document.createElement(tag), props);
        parent.append(element);
        return element;
    };

    add(document.head || document.documentElement, 'style', { textContent: PILL_STYLE });

    const root = document.createElement('span');
    root.id = 'polimi-time-pill';
    root.tabIndex = 0;

    const normal = add(root, 'span', { className: 'state' });
    add(normal, 'img', { src: chrome.runtime.getURL('icons/icon48.png'), alt: '' });
    const label = add(normal, 'span');
    const left = add(label, 'b');
    label.append(' ' + chrome.i18n.getMessage('untilEnd'));

    const skipping = add(root, 'span', { className: 'state skipping' });
    add(skipping, 'span', { textContent: '\u00bb', ariaHidden: 'true' });
    add(skipping, 'b', { textContent: chrome.i18n.getMessage('skippingPause') });

    // A popover sits above everything: players clip what overflows their bar
    const details = add(root, 'div', { id: 'polimi-time-details', popover: 'manual' });
    const endRow = add(details, 'div', { textContent: chrome.i18n.getMessage('endsAt') });
    const end = add(endRow, 'b');
    const savedRow = add(details, 'div', { textContent: chrome.i18n.getMessage('savedTime') });
    const saved = add(savedRow, 'b');

    const open = () => {
        details.showPopover?.();
        const pill = root.getBoundingClientRect();
        const box = details.getBoundingClientRect();
        const x = pill.left + (pill.width - box.width) / 2;
        const above = pill.top - box.height - 10;
        details.style.left = Math.max(8, Math.min(x, innerWidth - box.width - 8)) + 'px';
        details.style.top = (above >= 8 ? above : pill.bottom + 10) + 'px';
    };
    const close = () => {
        if (details.isConnected) details.hidePopover?.();
    };
    root.addEventListener('mouseenter', open);
    root.addEventListener('focus', open);
    root.addEventListener('mouseleave', close);
    root.addEventListener('blur', close);

    return { root, left, end, saved, savedRow };
}

// Where the player shows its own time: Webex (wxp, video.js) or SharePoint
function findTimeContainer() {
    const known = document.querySelector('wxp-time-display')
        || document.querySelector('.vjs-time-control')
        || document.querySelector('.vjs-duration-display');
    if (known) return known;

    // SharePoint: a div with aria-hidden and text like "1:44:13 / 2:20:42"
    for (const div of document.querySelectorAll('div[aria-hidden="true"]')) {
        if (div.textContent.includes(' / ') && /\d:\d\d/.test(div.textContent)) {
            return div.parentElement;
        }
    }
    return null;
}

// secondsLeft: real time to the end. secondsSaved: how much of it silences save.
function showTimePill(secondsLeft, secondsSaved, isSkipping) {
    timePill ??= buildTimePill();

    // Players may build their bar late, or rebuild it
    if (!timePill.root.isConnected) {
        if (Date.now() - lastPlacement < 1000) return;
        lastPlacement = Date.now();
        const container = findTimeContainer();
        if (!container) return;
        container.style.overflow = 'visible'; // the pill is taller than the time's line
        container.append(timePill.root);
    }

    timePill.root.classList.toggle('skip', isSkipping);
    timePill.left.textContent = formatTimeContent(secondsLeft);
    timePill.end.textContent = new Date(Date.now() + secondsLeft * 1000)
        .toLocaleTimeString(chrome.i18n.getUILanguage(), { hour: '2-digit', minute: '2-digit' });
    timePill.saved.textContent = formatTimeContent(secondsSaved);
    timePill.savedRow.hidden = secondsSaved < 1;
}

function hideTimePill() {
    timePill?.root.remove();
    lastPlacement = 0;
}
