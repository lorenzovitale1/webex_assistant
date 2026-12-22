const test = require('node:test');
const assert = require('node:assert');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const EXTENSION = join(__dirname, '..', 'webex_assistant_extension');
const read = (file) => readFileSync(join(EXTENSION, file), 'utf8');
const locales = readdirSync(join(EXTENSION, '_locales'));
const messages = (locale) => JSON.parse(read(`_locales/${locale}/messages.json`));

test('every language has the same messages, none empty', () => {
    const names = Object.keys(messages('en')).sort();
    for (const locale of locales) {
        assert.deepStrictEqual(Object.keys(messages(locale)).sort(), names, locale);
        for (const [name, { message }] of Object.entries(messages(locale))) assert.ok(message, `${locale}: ${name}`);
    }
});

test('every message used exists, and every message is used', () => {
    const code = ['manifest.json', 'popup.html', 'popup.js', 'time-pill.js'].map(read).join('\n');
    const names = Object.keys(messages('en'));
    for (const [, name] of code.matchAll(/__MSG_([a-z]\w*?)__/gi)) {
        assert.ok(name === 'name' || names.includes(name), `missing: ${name}`); // __MSG_name__ is in a comment
    }
    for (const name of names) {
        assert.ok(code.includes(`__MSG_${name}__`) || code.includes(`'${name}'`), `unused: ${name}`);
    }
});

test('the store accepts the description (132 characters at most)', () => {
    for (const locale of locales) assert.ok(messages(locale).description.message.length <= 132, locale);
});
