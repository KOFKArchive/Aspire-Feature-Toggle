// Reading and editing the "Features" section of an appsettings file.
// No vscode imports, so this can be unit tested with Node alone.
import { Node, ParseError, parseTree } from "jsonc-parser";
import type { Feature } from "./protocol";

/** Finds a property's value. Keys are matched ignoring case, as .NET configuration does. */
function property(node: Node | undefined, key: string): Node | undefined {
    if (node?.type !== "object") {
        return undefined;
    }
    const match = node.children?.find(
        (child) =>
            String(child.children?.[0].value).toLowerCase() ===
            key.toLowerCase(),
    );
    return match?.children?.[1];
}

function featuresNode(text: string): Node {
    const errors: ParseError[] = [];
    // appsettings files may contain comments and trailing commas.
    const root = parseTree(text, errors, { allowTrailingComma: true });
    if (!root || errors.length > 0) {
        throw new Error("The file is not valid JSON.");
    }
    const features = property(root, "Features");
    if (features?.type !== "object") {
        throw new Error('The file has no "Features" section.');
    }
    return features;
}

/** Lists every entry under "Features" that has a true or false "Enabled" value. */
export function parseFeatures(text: string): Feature[] {
    const features: Feature[] = [];
    for (const child of featuresNode(text).children ?? []) {
        const [key, value] = child.children ?? [];
        const enabled = property(value, "Enabled");
        if (enabled?.type === "boolean") {
            features.push({ name: String(key.value), enabled: enabled.value });
        }
    }
    return features;
}

/** Returns the text with one "Enabled" value replaced. Nothing else changes. */
export function setFeatureEnabled(
    text: string,
    name: string,
    enabled: boolean,
): string {
    const node = property(property(featuresNode(text), name), "Enabled");
    if (node?.type !== "boolean") {
        throw new Error(`"${name}" has no true or false "Enabled" value.`);
    }
    return (
        text.slice(0, node.offset) +
        String(enabled) +
        text.slice(node.offset + node.length)
    );
}
