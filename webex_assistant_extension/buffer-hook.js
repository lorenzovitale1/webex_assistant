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

// Runs in the page's own world, before the player: hands lookahead.js a copy of the
// audio the player loads. Nothing is downloaded twice, and the player never notices.
(() => {
    const urls = new WeakMap(); // MediaSource -> its blob: address, the video's src
    const buffers = new WeakMap(); // SourceBuffer -> { id, mediaSource }
    let lastId = 0;

    const { createObjectURL } = URL;
    URL.createObjectURL = function (object) {
        const url = createObjectURL.apply(this, arguments);
        if (object instanceof MediaSource) urls.set(object, url);
        return url;
    };

    const { addSourceBuffer } = MediaSource.prototype;
    MediaSource.prototype.addSourceBuffer = function (type) {
        const buffer = addSourceBuffer.apply(this, arguments);
        if (/mp4.*(mp4a|opus)/i.test(type)) buffers.set(buffer, { id: ++lastId, mediaSource: this });
        return buffer;
    };

    // In Safari the Webex player hands the whole video to the browser (HLS), where nothing can
    // be heard and high speeds get stuck. Told that HLS is missing, as in Chrome, it loads the
    // pieces itself.
    const isSafari = navigator.vendor.startsWith('Apple');
    if (isSafari && location.hostname.endsWith('.webex.com')
        && MediaSource.isTypeSupported('video/mp4; codecs="avc1.4d401f,mp4a.40.2"')) {
        const { canPlayType } = HTMLMediaElement.prototype;
        HTMLMediaElement.prototype.canPlayType = function (type) {
            return /mpegurl/i.test(type) ? '' : canPlayType.apply(this, arguments);
        };
    }

    const { appendBuffer } = SourceBuffer.prototype;
    SourceBuffer.prototype.appendBuffer = function (data) {
        try {
            const known = buffers.get(this);
            if (known && this.mode === 'segments') {
                const copy = ArrayBuffer.isView(data)
                    ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
                    : data.slice(0);
                window.postMessage({
                    type: 'polimi-webex-assistant:audio',
                    url: urls.get(known.mediaSource) ?? '', // none if given to the video as its srcObject
                    buffer: known.id,
                    offset: this.timestampOffset,
                    data: copy
                }, '/', [copy]);
            }
        } catch (e) { /* the player comes first */ }
        return appendBuffer.apply(this, arguments);
    };
})();
