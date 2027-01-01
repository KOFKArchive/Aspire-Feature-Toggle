import * as vscode from "vscode";
import { LauncherViewProvider, openPanel, VIEW_ID } from "./panel";

export function activate(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand("aspireFeatureToggle.open", () =>
            openPanel(context),
        ),
        vscode.window.registerWebviewViewProvider(
            VIEW_ID,
            new LauncherViewProvider(context),
        ),
    );
}

export function deactivate(): void {}
