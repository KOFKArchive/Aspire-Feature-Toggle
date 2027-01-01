import { test } from "node:test";
import * as assert from "node:assert/strict";
import { parseFeatures, setFeatureEnabled } from "../features";

const settings = `{
    // local overrides
    "Logging": { "Enabled": true },
    "Features": {
        "JAM": {
            "Enabled": false
        },
        "HouseEvents": { "Enabled": true, "Note": "keep" },
    }
}
`;

test("lists features in file order", () => {
    assert.deepStrictEqual(parseFeatures(settings), [
        { name: "JAM", enabled: false },
        { name: "HouseEvents", enabled: true },
    ]);
});

test("skips entries without a true or false Enabled value", () => {
    const text = '{"Features":{"A":{},"B":{"Enabled":"yes"},"C":true}}';
    assert.deepStrictEqual(parseFeatures(text), []);
});

for (const [name, from, to] of [
    ["JAM", '"Enabled": false', '"Enabled": true'],
    ["HouseEvents", '"Enabled": true, "Note"', '"Enabled": false, "Note"'],
]) {
    test(`toggling ${name} changes only its value`, () => {
        const enabled = to.includes("true");
        assert.strictEqual(
            setFeatureEnabled(settings, name, enabled),
            settings.replace(from, to),
        );
    });
}

test("keeps Windows line endings", () => {
    const text = settings.replaceAll("\n", "\r\n");
    assert.strictEqual(
        setFeatureEnabled(text, "JAM", true),
        text.replace('"Enabled": false', '"Enabled": true'),
    );
});

for (const [text, message] of [
    ["{ not json", /not valid JSON/],
    ["{}", /no "Features" section/],
] as const) {
    test(`rejects ${text}`, () => {
        assert.throws(() => parseFeatures(text), message);
    });
}

test("rejects an unknown feature", () => {
    assert.throws(() => setFeatureEnabled(settings, "Nope", true), /Nope/);
});
