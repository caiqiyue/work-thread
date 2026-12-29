# <img src="docs/assets/icon.png" width="44" alt=""> cldex

[简体中文](README.md) · **English**

## Switch projects. Pick up where you left off.

cldex is an AI coding workspace for **macOS and Windows**. Keep local projects and SSH workspaces together. Open a terminal, inspect files and review Git changes alongside your coding sessions.

[Product tour and interactive demo](site/index.html?lang=en) · [Quick start](#quick-start) · [Platform differences](#platform-differences) · [Docs](docs/index.md) · [Report an issue](https://github.com/caiqiyue/work-thread/issues)

[![Interactive example with local and SSH projects](docs/assets/workspace-en.png)](site/index.html?lang=en)

_The interactive preview uses sample data. This fork currently runs from source. No installer is available for this build._

## Try a real workflow

Imagine you’re fixing a shopping cart badge when a teammate asks about a pagination bug.

1. **Work locally.** Choose Codex and point it at your storefront directory. Ask how the badge counts duplicate items. Review the proposed change in Git Diff.
2. **Switch to SSH.** Connect to the backend host and open Claude Code in the remote project. Run the pagination tests in the terminal.
3. **Return to the cart.** Open the original project's Codex history and resume a conversation in a new tab. Browsing history leaves active sessions owned by other processes alone.

Use Git worktrees to isolate parallel changes, enable the optional Feishu extension or access your workspace from Web Desktop. See the [repository guide](docs/repository.md) and [provider support](PROVIDER-SUPPORT.md).

## Quick start

Install Git, Node.js 22+ (24 recommended per `.nvmrc`), npm, Python 3 and at least one authenticated agent CLI. Install the native build tools below, then run these commands in Terminal or PowerShell.

```sh
git clone https://github.com/caiqiyue/work-thread.git
cd work-thread
npm ci
npm run dev
```

The initial installation downloads Electron and builds native modules. Make sure npm and Electron downloads are reachable. On later launches run `npm run dev` from the repository. Development mode uses a separate data directory.

## Platform differences

| Feature                 | macOS                                                                 | Windows                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Build tools             | Run `xcode-select --install`                                          | Install Visual Studio 2022 Build Tools with Desktop development with C++. See the [Windows guide](BUILDING_WINDOWS.md). |
| Development icon        | The first launch creates a cldex.app bundle with the tiger Dock icon. | The standard Electron launcher uses the project's ICO for the window.                                                   |
| Shortcuts and menus     | Use ⌘ shortcuts and the system menu bar.                              | Use Ctrl shortcuts and the native title bar by default.                                                                 |
| Closing the last window | Reopen from the Dock or quit with ⌘Q.                                 | The app exits.                                                                                                          |

**Switch to English** under **设置 → 常规 → 界面语言 → English**. New profiles start in Simplified Chinese. Choose a light, dark or system theme in Settings. Preferences persist across launches. Commands, model IDs, paths and user content stay unchanged.

## Interactive demo

Open [site/index.html](site/index.html) in a local browser or run `python3 -m http.server 8080 --bind 127.0.0.1 --directory site` at the repository root and visit [the English demo](http://localhost:8080/?lang=en). On Windows use `py` in place of `python3`. The demo runs entirely in the browser and never connects to your hosts or executes commands.

## Optional integrations and privacy

- SSH requires a working client and a configured host with the relevant CLI installed.
- Enable Feishu under Settings → Extensions. Install the official CLI, configure the app credentials and test the connection. Grant only the permissions required for your documents. See [Feishu setup in Chinese](README.md#飞书配置).
- Agents inherit your user permissions. Review projects and instructions before running them. Keep credentials, session content and remote access links private.
- This fork does not connect to upstream telemetry, leaderboards or fixed-link relays by default. Existing data is read through compatible paths and migrated without overwriting it.

## Development

Use `npm run lint` for TypeScript, `npm run lint:eslint` for ESLint and `npm test -- <test-file>` for focused tests. The `build:main`, `build:renderer` and `build:cli` npm scripts compile development outputs. Packaging and publishing are separate tasks.

[Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Upstream attribution](UPSTREAM.md) · [AGPL-3.0](LICENSE)
