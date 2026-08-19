// bridge_driver.js — keep an interactive `zeus bridge` REPL alive and drive it
// via files, so an agent (with no "write to stdin" tool) can send commands
// across many turns and read output.
//
// Usage:
//   1. Run DETACHED so it survives between turns:
//        node scripts/bridge_driver.js
//      (In the Copilot PowerShell tool: mode async, detach true.)
//   2. Send a command by appending ONE line to the control file:
//        Add-Content -Path <dir>\bridge_cmd.txt -Value 'connect'
//        Add-Content -Path <dir>\bridge_cmd.txt -Value 'install -t "Amazfit Active 3 Premium"'
//        Add-Content -Path <dir>\bridge_cmd.txt -Value 'screenshot'
//   3. Read output from the log file:
//        Get-Content <dir>\bridge_log.txt -Tail 40
//   4. Send the literal line  __EXIT__  to close stdin and let the bridge exit.
//
// Notes:
//   * Keeps the child's stdin OPEN the whole time; a finite piped command list
//     that closes stdin makes zeus's readline crash (ERR_USE_AFTER_CLOSE).
//   * Escape sequences: write "\u001b[B" in the control file to send Down-arrow
//     (used only if an inquirer menu appears — prefer -t "<Device>" to avoid it).
//
// Adjust PROJECT_DIR / IO dir to your project.

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const PROJECT_DIR = process.env.ZEPP_PROJECT_DIR || process.cwd();
const IO_DIR = process.env.ZEPP_BRIDGE_IO || path.join(PROJECT_DIR, "_investigate");
const cmdFile = path.join(IO_DIR, "bridge_cmd.txt");
const logFile = path.join(IO_DIR, "bridge_log.txt");

fs.mkdirSync(IO_DIR, { recursive: true });
fs.writeFileSync(logFile, "");
fs.writeFileSync(cmdFile, "");

const child = spawn("zeus", ["bridge"], {
  cwd: PROJECT_DIR,
  shell: true,
  stdio: ["pipe", "pipe", "pipe"],
  env: process.env,
});

fs.appendFileSync(logFile, `[driver pid ${process.pid}] [bridge pid ${child.pid}]\n`);
child.stdout.on("data", (d) => fs.appendFileSync(logFile, d));
child.stderr.on("data", (d) => fs.appendFileSync(logFile, d));
child.on("exit", (c, s) => fs.appendFileSync(logFile, `\n[bridge exited code=${c} signal=${s}]\n`));

function send(line) {
  if (line === "") return;
  if (line === "__EXIT__") {
    fs.appendFileSync(logFile, `\n>>> ${line}\n`);
    child.stdin.end();
    return;
  }
  const out = line.replace(/\\u001b/g, "\u001b"); // allow escape sequences from the file
  child.stdin.write(out + "\n");
  fs.appendFileSync(logFile, `\n>>> ${line}\n`);
}

// Tail the control file by byte offset (robust to trailing newlines).
let pos = 0;
let pending = "";
setInterval(() => {
  let stat;
  try {
    stat = fs.statSync(cmdFile);
  } catch {
    return;
  }
  if (stat.size < pos) {
    pos = 0;
    pending = "";
  } // file was truncated/reset
  if (stat.size === pos) return;
  const fd = fs.openSync(cmdFile, "r");
  const buf = Buffer.alloc(stat.size - pos);
  fs.readSync(fd, buf, 0, buf.length, pos);
  fs.closeSync(fd);
  pos = stat.size;
  pending += buf.toString("utf8");
  const lines = pending.split(/\r?\n/);
  pending = lines.pop() || "";
  for (const line of lines) send(line);
}, 400);
