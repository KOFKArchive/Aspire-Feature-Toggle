// Entry point for the webview. The build bundles this file and everything it imports.
// It never reads files or runs processes itself; it only renders data sent by the extension.
import type { HostMessage, ViewState, WebviewMessage } from "../src/protocol";
import { button, el } from "./components/dom";
import { FeatureButton } from "./components/FeatureButton";

const vscode = acquireVsCodeApi();
const root = document.getElementById("root")!;

const send = (msg: WebviewMessage): void => vscode.postMessage(msg);

function render(state: ViewState): void {
    root.textContent = "";

    const header = el("header", "featureToggle-header");
    header.appendChild(el("h1", "", "Aspire Feature Toggle"));
    header.appendChild(
        el(
            "span",
            `featureToggle-header-status${state.running ? " running" : ""}`,
            state.running ? "Running" : "Stopped",
        ),
    );
    header.appendChild(
        button(
            "",
            "Start",
            () => send({ type: "start" }),
            state.running || state.startBlocked !== null,
        ),
    );
    header.appendChild(
        button("", "Stop", () => send({ type: "stop" }), !state.running),
    );
    root.appendChild(header);

    const file = el("div", "featureToggle-file");
    file.appendChild(
        el("span", "featureToggle-file-path", state.file ?? "No file selected"),
    );
    file.appendChild(
        button("", "Select file", () => send({ type: "selectFile" })),
    );
    root.appendChild(file);

    if (state.error) {
        root.appendChild(el("div", "featureToggle-error", state.error));
    }
    if (state.file && state.startBlocked) {
        root.appendChild(el("div", "featureToggle-notice", state.startBlocked));
    }
    if (state.restartNeeded) {
        root.appendChild(
            el("div", "featureToggle-notice", "Restart to apply changes."),
        );
    }

    if (state.file && !state.error && state.features.length === 0) {
        root.appendChild(
            el("div", "featureToggle-notice", "No features found in this file."),
        );
    }

    const grid = el("div", "featureToggle-grid");
    for (const feature of state.features) {
        grid.appendChild(
            FeatureButton(feature, () =>
                send({
                    type: "toggle",
                    name: feature.name,
                    enabled: !feature.enabled,
                }),
            ),
        );
    }
    root.appendChild(grid);
}

window.addEventListener("message", (event: MessageEvent<HostMessage>) => {
    render(event.data.state);
});

send({ type: "ready" });
