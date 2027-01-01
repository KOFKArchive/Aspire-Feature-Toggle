# Aspire Feature Toggle

A VS Code extension that turns the features of an Aspire AppHost on and off, and starts or stops the AppHost.

![The Aspire Feature Toggle panel, with a button for each app. Enabled apps are green, and Start and Stop are at the top right.](media/Example.png)

## Use

1. Click the Aspire Feature Toggle icon in the activity bar, or run **Aspire Feature Toggle: Open**.
2. Select the `.json` file that has your `Features` section. The choice is saved for the workspace.
3. Click an app to switch its `Enabled` value. Green means enabled.
4. **Start** runs `dotnet run` in the folder of the selected file. **Stop** ends it.

The file should look like this:

```json
{
    "Features": {
        "MyApp": { "Enabled": true }
    }
}
```

- Only the `true` or `false` value is rewritten. Comments and formatting are kept.
- A file with unsaved changes is not edited. Save it first.
- Start and Stop only cover runs started from this extension, not F5 or a `dotnet run` you typed yourself.

## Requirements

The .NET SDK, with `dotnet` on your PATH.

## Development

```bash
npm install
npm run compile   # type checks, then builds the extension and the webview
npm test          # runs the unit tests
npm run package   # builds aspire-feature-toggle-<version>.vsix
```

Press F5 to try changes. Install a package with `code --install-extension aspire-feature-toggle-<version>.vsix`.

Don't edit `media/toggle.js` by hand. It is built from `webview/`.
