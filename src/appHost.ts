// Runs "dotnet run" as a VS Code task, so its output shows in the terminal panel.
import * as vscode from "vscode";

const TASK_TYPE = "aspireFeatureToggle";

function runningExecution(): vscode.TaskExecution | undefined {
    return vscode.tasks.taskExecutions.find(
        (execution) => execution.task.definition.type === TASK_TYPE,
    );
}

export function isRunning(): boolean {
    return runningExecution() !== undefined;
}

/** Returns why the folder cannot be run, or null if it can. */
export async function startBlockedReason(
    folder: vscode.Uri,
): Promise<string | null> {
    try {
        const entries = await vscode.workspace.fs.readDirectory(folder);
        return entries.some(([name]) => name.endsWith(".csproj"))
            ? null
            : "Start is unavailable: the selected file's folder has no .csproj.";
    } catch {
        return "Start is unavailable: the selected file's folder cannot be read.";
    }
}

export async function startAppHost(folder: vscode.Uri): Promise<void> {
    if (isRunning()) {
        return;
    }
    const task = new vscode.Task(
        { type: TASK_TYPE },
        vscode.workspace.getWorkspaceFolder(folder) ??
            vscode.TaskScope.Workspace,
        "AppHost",
        "Aspire Feature Toggle",
        new vscode.ProcessExecution("dotnet", ["run"], { cwd: folder.fsPath }),
        [],
    );
    await vscode.tasks.executeTask(task);
}

export function stopAppHost(): void {
    runningExecution()?.terminate();
}

/** Calls the listener when the AppHost starts or ends, however it ends. */
export function onAppHostChange(listener: () => void): vscode.Disposable {
    const notify = (event: vscode.TaskStartEvent | vscode.TaskEndEvent): void => {
        if (event.execution.task.definition.type === TASK_TYPE) {
            listener();
        }
    };
    return vscode.Disposable.from(
        vscode.tasks.onDidStartTask(notify),
        vscode.tasks.onDidEndTask(notify),
    );
}
