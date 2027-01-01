import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import {
    isRunning,
    onAppHostChange,
    startAppHost,
    startBlockedReason,
    stopAppHost,
} from "./appHost";
import { parseFeatures, setFeatureEnabled } from "./features";
import type { Feature, ViewState, WebviewMessage } from "./protocol";

export const VIEW_ID = "aspireFeatureToggle.launcher";

const FILE_KEY = "selectedFile";

let currentPanel: vscode.WebviewPanel | undefined;

/** The features the AppHost was started with, to tell when a restart is needed. */
let startedWith: string | undefined;

/** Shows the feature toggles as a tab in the editor area. */
export function openPanel(context: vscode.ExtensionContext): void {
    if (currentPanel) {
        currentPanel.reveal(vscode.ViewColumn.Active);
        return;
    }

    const mediaUri = vscode.Uri.joinPath(context.extensionUri, "media");
    const panel = vscode.window.createWebviewPanel(
        "aspireFeatureToggle",
        "Aspire Feature Toggle",
        vscode.ViewColumn.Active,
        {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [mediaUri],
        },
    );
    currentPanel = panel;
    panel.iconPath = vscode.Uri.joinPath(mediaUri, "toggle.svg");

    const stop = attachPanel(panel.webview, context);
    panel.webview.html = buildHtml(panel.webview, context.extensionUri);
    panel.onDidDispose(() => {
        stop();
        currentPanel = undefined;
    });
}

/**
 * Backs the activity bar icon. VS Code always opens a sidebar for an icon,
 * so this opens the editor tab and then closes the empty sidebar again.
 */
export class LauncherViewProvider implements vscode.WebviewViewProvider {
    constructor(private readonly context: vscode.ExtensionContext) {}

    resolveWebviewView(view: vscode.WebviewView): void {
        view.webview.options = { enableScripts: false };
        view.webview.html = "<!DOCTYPE html><html><body></body></html>";

        // VS Code only calls resolveWebviewView once per sidebar view, so opening
        // from here alone misses later clicks. Open whenever the view becomes visible.
        const openAndCloseSidebar = (): void => {
            if (!view.visible) {
                return;
            }
            openPanel(this.context);
            void vscode.commands.executeCommand(
                "workbench.action.closeSidebar",
            );
        };

        view.onDidChangeVisibility(openAndCloseSidebar);
        openAndCloseSidebar();
    }
}

function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

async function readText(file: vscode.Uri): Promise<string> {
    const bytes = await vscode.workspace.fs.readFile(file);
    // Fail on anything that is not UTF-8 rather than damage it on save.
    // ignoreBOM keeps a byte order mark in the string, so it can be written back.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        bytes,
    );
}

async function writeFeature(
    file: vscode.Uri,
    name: string,
    enabled: boolean,
): Promise<void> {
    const unsaved = vscode.workspace.textDocuments.some(
        (doc) => doc.isDirty && doc.uri.toString() === file.toString(),
    );
    if (unsaved) {
        throw new Error(
            "The file has unsaved changes. Save it, then try again.",
        );
    }

    const text = await readText(file);
    const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
    const updated =
        bom + setFeatureEnabled(text.slice(bom.length), name, enabled);
    await vscode.workspace.fs.writeFile(file, new TextEncoder().encode(updated));
}

async function readFeatures(file: vscode.Uri): Promise<Feature[]> {
    const text = await readText(file);
    return parseFeatures(text.replace(/^\uFEFF/, ""));
}

/**
 * Keeps the webview up to date with the selected file and the AppHost,
 * and handles requests from the webview. Returns a function that stops it.
 */
function attachPanel(
    webview: vscode.Webview,
    context: vscode.ExtensionContext,
): () => void {
    let watcher: vscode.FileSystemWatcher | undefined;
    // Runs one request at a time, so two quick clicks cannot overwrite each other.
    let queue: Promise<void> = Promise.resolve();
    let actionError: string | null = null;

    const selectedFile = (): vscode.Uri | undefined => {
        const saved = context.workspaceState.get<string>(FILE_KEY);
        return saved ? vscode.Uri.parse(saved) : undefined;
    };

    const refresh = async (): Promise<void> => {
        const file = selectedFile();
        const state: ViewState = {
            file: file ? vscode.workspace.asRelativePath(file) : null,
            features: [],
            error: actionError,
            running: isRunning(),
            startBlocked: "Select a file to enable Start.",
            restartNeeded: false,
        };

        if (file) {
            const folder = vscode.Uri.joinPath(file, "..");
            state.startBlocked = await startBlockedReason(folder);
            try {
                state.features = await readFeatures(file);
                state.restartNeeded =
                    state.running &&
                    startedWith !== undefined &&
                    startedWith !== JSON.stringify(state.features);
            } catch (err) {
                state.error = `Could not read the file: ${errorText(err)}`;
            }
        }

        await webview.postMessage({ type: "state", state });
    };

    const enqueue = (work: () => Promise<void>): void => {
        queue = queue.then(async () => {
            try {
                await work();
            } catch (err) {
                actionError = errorText(err);
            }
            await refresh();
        });
    };

    const update = (): void => enqueue(async () => {});

    const watchFile = (): void => {
        watcher?.dispose();
        watcher = undefined;
        const file = selectedFile();
        if (!file) {
            return;
        }
        watcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(
                vscode.Uri.joinPath(file, ".."),
                path.posix.basename(file.path),
            ),
        );
        watcher.onDidChange(update);
        watcher.onDidCreate(update);
        watcher.onDidDelete(update);
    };

    const selectFile = async (): Promise<void> => {
        const picked = await vscode.window.showOpenDialog({
            title: "Select the appsettings file",
            defaultUri:
                selectedFile() ?? vscode.workspace.workspaceFolders?.[0]?.uri,
            canSelectMany: false,
            filters: { JSON: ["json"] },
        });
        if (!picked) {
            return;
        }
        if (!vscode.workspace.getWorkspaceFolder(picked[0])) {
            throw new Error("Choose a file inside the open workspace.");
        }
        await context.workspaceState.update(FILE_KEY, picked[0].toString());
        watchFile();
    };

    const start = async (): Promise<void> => {
        const file = selectedFile();
        if (!file) {
            return;
        }
        const folder = vscode.Uri.joinPath(file, "..");
        if (await startBlockedReason(folder)) {
            return;
        }
        // Save what the AppHost is about to read. An unreadable file is reported by refresh.
        startedWith = JSON.stringify(
            await readFeatures(file).catch(() => []),
        );
        await startAppHost(folder);
    };

    const messageSub = webview.onDidReceiveMessage((msg: WebviewMessage) => {
        enqueue(async () => {
            actionError = null;
            switch (msg.type) {
                case "selectFile":
                    await selectFile();
                    break;
                case "toggle": {
                    const file = selectedFile();
                    if (file) {
                        await writeFeature(file, msg.name, msg.enabled);
                    }
                    break;
                }
                case "start":
                    await start();
                    break;
                case "stop":
                    stopAppHost();
                    break;
            }
        });
    });

    const appHostSub = onAppHostChange(update);
    watchFile();

    return () => {
        watcher?.dispose();
        appHostSub.dispose();
        messageSub.dispose();
    };
}

/**
 * Loads media/toggle.html and fills in the URIs of its CSS and JS.
 * The page uses external files only, so the CSP needs just the webview's own source.
 */
function buildHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
    const mediaUri = vscode.Uri.joinPath(extensionUri, "media");
    const template = fs.readFileSync(
        vscode.Uri.joinPath(mediaUri, "toggle.html").fsPath,
        "utf8",
    );
    const styleUri = webview.asWebviewUri(
        vscode.Uri.joinPath(mediaUri, "toggle.css"),
    );
    const scriptUri = webview.asWebviewUri(
        vscode.Uri.joinPath(mediaUri, "toggle.js"),
    );

    return template
        .replaceAll("{{cspSource}}", webview.cspSource)
        .replaceAll("{{styleUri}}", styleUri.toString())
        .replaceAll("{{scriptUri}}", scriptUri.toString());
}
