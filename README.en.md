# cldex

[简体中文](README.md) · **English**　　[Quick start](#quick-start) · [Mac and Windows](#platform-differences) · [Interactive demo](#interactive-demo) · [Docs](docs/index.md)

cldex is a desktop workspace for developers using Codex, Claude Code and other command-line agents. Pick a local or SSH project on the left, work with your agent in the center and browse files or session history on the right.

<p align="center">
  <a href="https://caiqiyue.github.io/work-thread/?lang=en">
    <img src="https://raw.githubusercontent.com/caiqiyue/work-thread/main/site/pair.png" alt="Open the interactive cldex product page" width="680">
  </a>
  <br>
  <a href="https://caiqiyue.github.io/work-thread/?lang=en"><strong>Open the interactive product page ↗</strong></a>
  ·
  <a href="https://github.com/caiqiyue/work-thread/releases/latest">Download for macOS and Windows</a>
  ·
  <a href="docs/index.md">Read the documentation</a>
</p>

GitHub displays this repository page as a static README. Use the image or link above to open the interactive [GitHub Pages product site](https://caiqiyue.github.io/work-thread/?lang=en).

New profiles start in Simplified Chinese. Choose English under 设置 → 常规 → 界面语言.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/en-dark.png">
  <img alt="The cldex desktop with a project list, an order timeout investigation and a file browser." src="site/en-light.png">
</picture>

_Actual app with sample data. View in [dark mode](site/en-dark.png) or [light mode](site/en-light.png)._

## Ask a diff “Could this create two orders?”

A pull request adds two retries to every HTTP request. That may be fine for a lookup. What if the server saved the order but the response timed out?

1. **Select a change.** In Repository → Code Review, compare branches or open a PR or MR. Select the retry call and ask how it handles order creation.
2. **Check the evidence.** A separate read-only agent reviews the change against project guidelines. Ask which tests cover a lost response and mark the hunk for changes. The development conversation stays untouched.
3. **Hand off a specific fix.** Write “Simulate a timeout after persistence and assert that only one order exists.” The task joins the development queue when you explicitly send it.
4. **Review the delivery.** Select files, edit the suggested commit message and confirm Commit and Push separately by default.

Review requires a CLI that can enforce read-only access. Selected code and context go to the configured model service. A new comparison may invalidate earlier explanations. [Review limits and GitHub / GitLab setup](docs/repository.md)

## Working across projects

| When you need to                        | In cldex                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Continue yesterday’s Codex conversation | Browse project history and resume in a new tab. Browsing leaves other processes’ sessions alone. |
| Debug on another host                   | Configure SSH, select a remote directory and use the host's agents and terminal.                 |
| Work on two branches at once            | Use separate Git worktrees and inspect changes in each directory.                                |
| Check a requirement                     | Enable the optional Feishu extension to browse authorized documents and Markdown files.          |

## Continue a project in a new session

Select **Enable project Harness** when creating or editing a desktop agent. It is off by default. On activation, the agent uses the bundled guide to create a workflow and `session-handoff.md` under `.cldex/harness/`. Each new session starts with a read-only review of progress, blockers and known issues. Input pauses during setup. You can retry a failed turn.

Automatic prompts stay out of the chat view but use model quota and may appear in provider records. Disabling Harness leaves the generated files in place. Review them before committing.

## Install a project skill

When creating or editing a Codex or Claude Code agent, choose a Git working directory. Paste a trusted Git URL into **Project skills**, click **Check skills**, then choose a skill by name, description and source path. Inspection reads the default branch without running repository scripts. **Install** writes immediately, even if you later cancel the form. Start a fresh session to use the skill. **View installed** lists skills in the current provider’s project folder.

- [Codex](https://developers.openai.com/codex/skills/) uses `.agents/skills/<name>/SKILL.md` with YAML name and description. cldex blocks Claude-specific behaviors for Codex.
- [Claude Code](https://code.claude.com/docs/en/skills) uses `.claude/skills/<name>/SKILL.md` and can infer missing metadata from the directory and first line. Both require instructions.
- Agents using the same provider and working directory share these files. Global skills and existing directories are left alone. Use Git credentials on the project host, never tokens in URLs. SSH projects also need Node.js 18+ on the host.
- Local Git rules in `info/exclude` keep installed directories out of normal staging without changing the shared `.gitignore`. Forced adds, changed rules and other sync tools can still publish them.

## Close the tab and come back to a running task

On desktop, **+ → New Terminal** opens the project shell using Ghostty’s terminal parser through ghostty-web. No Ghostty installation is required. Your shell loads its own plugins. Ghostty desktop settings are not imported.

**New tmux** starts a session on the project’s local or SSH host. The macOS and Linux builds for arm64 and x64 include local tmux. Windows x64 installers and portable builds include MSYS2, Bash and tmux. Local tmux panes use Bash without WSL. Regular terminals keep your configured shell. Remote hosts need a working tmux executable.

Open **+ → tmux** and choose your computer or a saved SSH host. Create or attach to a session, then hover over its tab to split the pane horizontally or vertically. With default tmux bindings, press `Ctrl+B` then `D` to detach. Click reconnect on the tab to return.

Manually typed SSH commands stay outside session management. By default, closing a tab detaches the client. Exiting the last shell or rebooting the host ends the session.

## Quick start

Choose a package from [Releases](https://github.com/caiqiyue/work-thread/releases/latest). On Apple silicon, open the DMG and drag cldex to Applications. On Windows x64, choose Setup or Portable. These builds lack a verified publisher signature and Apple notarization. Check the release SHA-256 before opening. Install and sign in to Codex or Claude Code on the project host.

### Run from source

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
- Open Feishu documents in Files to enable the extension. Install the official CLI if none is detected, configure the app credentials and test the connection. Grant only the permissions required for your documents. See [Feishu setup in Chinese](README.md#飞书配置).
- Agents inherit your user permissions. Review projects and instructions before running them. Keep credentials, session content and remote access links private.
- This fork does not connect to upstream telemetry, leaderboards or fixed-link relays by default. Existing data is read through compatible paths and migrated without overwriting it.

## Development

Use `npm run lint` for TypeScript, `npm run lint:eslint` for ESLint and `npm test -- <test-file>` for focused tests. The `build:main`, `build:renderer` and `build:cli` npm scripts compile development outputs. Packaging and publishing are separate tasks.

[Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Upstream attribution](UPSTREAM.md) · [AGPL-3.0](LICENSE)
