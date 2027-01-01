// Types shared by the extension and the webview. Keep this file free of
// Node or DOM imports, because the webview build also reads it.

export interface Feature {
    name: string;
    enabled: boolean;
}

export interface ViewState {
    /** Workspace-relative path of the selected file, or null before one is chosen. */
    file: string | null;
    features: Feature[];
    /** Why the features could not be read or changed. */
    error: string | null;
    running: boolean;
    /** Why the AppHost cannot be started, or null if it can. */
    startBlocked: string | null;
    /** True when the features changed after the AppHost was started. */
    restartNeeded: boolean;
}

/** Messages sent from the webview to the extension. */
export type WebviewMessage =
    | { type: "ready" }
    | { type: "selectFile" }
    | { type: "toggle"; name: string; enabled: boolean }
    | { type: "start" }
    | { type: "stop" };

/** Messages sent from the extension to the webview. */
export type HostMessage = { type: "state"; state: ViewState };
