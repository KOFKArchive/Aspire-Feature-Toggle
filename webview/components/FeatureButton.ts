import type { Feature } from "../../src/protocol";
import { button, el } from "./dom";

/** Big button for one app. Green when the app is enabled. */
export function FeatureButton(
    feature: Feature,
    onToggle: () => void,
): HTMLButtonElement {
    const node = button("featureToggle-grid-button", "", onToggle);
    node.classList.toggle("enabled", feature.enabled);
    node.setAttribute("aria-pressed", String(feature.enabled));
    node.appendChild(
        el("span", "featureToggle-grid-button-name", feature.name),
    );
    node.appendChild(
        el(
            "span",
            "featureToggle-grid-button-state",
            feature.enabled ? "On" : "Off",
        ),
    );
    return node;
}
