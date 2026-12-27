import Command from "./command.js";

// In-memory drive: objects are folders, strings are files. Changes reset on reload.
const drive = {
  DOS: {},
  COMMANDS: {},
  "AUTOEXEC.BAT": "@ECHO OFF\nPROMPT $P$G\nPATH C:\\DOS",
  "CONFIG.SYS": "DEVICE=C:\\DOS\\HIMEM.SYS\nDOS=HIGH,UMB\nFILES=30",
  "README.TXT": "Welcome to the DOS mockup.\nTry DIR, CD DOS, MD GAMES and TYPE CONFIG.SYS.",
};
let cwd = [];

const location = () => "C:\\" + cwd.join("\\");

// Returns the path as a list of names, or null if it doesn't exist.
function resolve(path) {
  const text = path.toUpperCase().replace(/^C:/, "");
  const parts = text.startsWith("\\") ? [] : [...cwd];
  for (const name of text.split("\\")) {
    if (!name || name === ".") continue;
    if (name === "..") parts.pop();
    else if (isFolder(nodeAt(parts)) && Object.hasOwn(nodeAt(parts), name)) parts.push(name);
    else return null;
  }
  return parts;
}
function nodeAt(parts) {
  return parts.reduce((folder, name) => folder[name], drive);
}
const isFolder = node => typeof node === "object";
export class DirCommand extends Command {
  constructor() {
    super("dir", "List files and folders");
  }

  run([path = ""]) {
    const target = resolve(path);
    if (!target || !isFolder(nodeAt(target))) return "File not found";
    const entries = Object.entries(nodeAt(target));
    if (target.length) entries.unshift([".", {}], ["..", {}]);
    let files = 0, bytes = 0;
    const rows = entries.map(([name, node]) => {
      const [base, extension = ""] = name.startsWith(".") ? [name] : name.split(".");
      let size = "<DIR>     ";
      if (!isFolder(node)) {
        files++;
        bytes += node.length;
        size = String(node.length).padStart(10);
      }
      return base.padEnd(9) + extension.padEnd(4) + size + "  05-31-94   6:22a";
    });
    return [
      "", " Volume in drive C is MS-DOS_6", " Directory of C:\\" + target.join("\\"), "",
      ...rows,
      String(files).padStart(9) + " file(s)" + String(bytes).padStart(14) + " bytes",
      String(entries.length - files).padStart(9) + " dir(s)", "",
    ];
  }
}

export class CdCommand extends Command {
  constructor() {
    super("cd", "Change folder (CD DOS, CD ..)", ["chdir"]);
  }

  run([path], terminal) {
    if (!path) return location();
    const target = resolve(path);
    if (!target || !isFolder(nodeAt(target))) return "Invalid directory";
    cwd = target;
    terminal.setPrompt(location() + ">");
  }
}

export class MdCommand extends Command {
  constructor() {
    super("md", "Make a folder", ["mkdir"]);
  }

  run([name]) {
    if (!name) return "Required parameter missing";
    const upper = name.toUpperCase();
    if (!/^[A-Z0-9_-]{1,8}$/.test(upper) || Object.hasOwn(nodeAt(cwd), upper)) return "Unable to create directory";
    nodeAt(cwd)[upper] = {};
  }
}

export class TypeCommand extends Command {
  constructor() {
    super("type", "Show a text file");
  }

  run([path]) {
    if (!path) return "Required parameter missing";
    const target = resolve(path);
    if (!target) return "File not found - " + path.toUpperCase();
    const node = nodeAt(target);
    if (isFolder(node)) return "Access denied";
    return node.split("\n");
  }
}