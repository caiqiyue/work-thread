# Security policy

Report sensitive vulnerabilities through [GitHub private vulnerability reporting](https://github.com/caiqiyue/work-thread/security/advisories/new) when available. If it is unavailable, open a minimal issue asking for a private contact without disclosing exploit details or credentials.

For non-sensitive security improvements, use [project issues](https://github.com/caiqiyue/work-thread/issues). Never attach API keys, tokens, private keys or private conversation logs.

There is no guaranteed response time or bug bounty program.

## Known Security Considerations

The following are known aspects of cldex's design that users should be aware of:

### Process Execution

cldex spawns AI agents and terminal processes with the same privileges as the user running the application. This is by design - the agents need filesystem and command access to function. Users should:

- Only run cldex on projects they trust
- Be aware that AI agents can execute commands on your system
- Review agent actions, especially on sensitive repositories

### Local Web Server

cldex always runs a local web server so `maestro-cli` can control the app. Every route requires a random token in the URL, and that token grants full control, including terminals.

- While Live Mode is off, the server listens on `127.0.0.1` only. The token is in `cli-server.json` in the app data directory, readable only by your user.
- Turning Live Mode on restarts the server on every interface so a phone on your LAN can connect. The LAN URL is plain HTTP, so anyone who can watch your network traffic while Live Mode is on can read the token.
- Browser requests from a page the server did not serve are refused, so a web page that learns the URL cannot use it.
- The Cloudflare tunnel feature publishes the same server on a public HTTPS URL.
- Web Login (an Encore Feature) adds a sign-in on top of the token. A signed-in account has the same full control, so give accounts only to people you would trust at your keyboard. Only the desktop app or `maestro-cli` can manage accounts or switch Web Login on or off.

Users should:

- Turn Live Mode on only when they need it, and only on networks they trust
- Prefer the Cloudflare tunnel (HTTPS) over the LAN URL on shared Wi-Fi
- Be aware of who has access to Live and tunnel URLs

### IPC Security

cldex uses Electron's IPC for communication between the main process and renderer. We follow Electron security best practices including context isolation and a minimal preload API surface.

### Error reporting configuration

Do not configure upstream telemetry credentials for cldex builds. Any future error reporting must use project-owned configuration and document what data is sent.

## Security Best Practices in Codebase

For contributors, cldex enforces these security patterns:

- **Always use `execFileNoThrow`** for external commands - never shell-based execution
- **Validate all IPC inputs** in main process handlers
- **Minimize preload API surface** - only expose what's necessary
- **Sanitize file paths** before filesystem operations

See [CLAUDE.md](CLAUDE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) for more details.
