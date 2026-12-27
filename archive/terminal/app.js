import GreetCommand from "./commands/greet.js";
import MemoryCommand from "./commands/mem.js";
import { DirCommand, CdCommand, MdCommand, TypeCommand } from "./commands/filesystem.js";
import { HelpCommand, ClsCommand, VerCommand, EchoCommand, DateCommand, TimeCommand, ColorTestCommand } from "./commands/system.js";

const screen = document.querySelector("#screen");
const canvas = document.querySelector("#terminal-canvas");
const ctx = canvas.getContext("2d");
const cursor = document.querySelector("#dos-cursor");
const form = document.querySelector("#command-form");
const input = document.querySelector("#command-input");
const transcript = document.querySelector("#transcript");
let prompt = "C:\\>";
// To add a command, import its class and list it here. HELP picks it up.
const commands = [
  new HelpCommand(), new DirCommand(), new CdCommand(), new MdCommand(), new TypeCommand(),
  new ClsCommand(), new VerCommand(), new EchoCommand(), new DateCommand(), new TimeCommand(),
  new ColorTestCommand(), new GreetCommand(), new MemoryCommand(),
];
const commandsByName = new Map(commands.flatMap(command => [command.name, ...command.aliases].map(name => [name, command])));
const history = [];
const maxLines = 300; // keeps the canvas under browser size limits

let historyIndex = 0;
let lines = [];
let fontData;
let atlas;
let redrawQueued = false;

function announceLine(text) {
  const item = document.createElement("div");
  item.textContent = text || " ";
  transcript.appendChild(item);
  while (transcript.childElementCount > maxLines) transcript.firstElementChild.remove();
}
function appendLines(items) {
  for (const item of items) {
    if (item && typeof item === "object" && item.type === "palette") {
      lines.push(item);
      announceLine("DOS color palette swatches, colors 00 through 0F.");
    } else {
      const text = String(item ?? "");
      lines.push(text);
      announceLine(text);
    }
  }
  lines = lines.slice(-maxLines);
  draw();
  scrollToPrompt();
}
function scrollToPrompt() {
  screen.scrollTop = screen.scrollHeight;
}
function execute(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    appendLines([prompt]);
    return;
  }
  if (history.at(-1) !== trimmed) history.push(trimmed);
  historyIndex = history.length;
  appendLines([prompt + raw]);
  const [command, ...args] = trimmed.replace(/^(cd|chdir|dir)(?=[.\\])/i, "$1 ").split(/\s+/);
  const found = commandsByName.get(command.toLowerCase());
  if (!found) return appendLines(["Bad command or file name"]);
  const terminal = {
    commands,
    text: raw.trimStart().slice(command.length + 1),
    clear() {
      lines = [];
      transcript.replaceChildren();
      draw();
    },
    setPrompt(value) {
      prompt = value;
      draw();
    },
  };
  try {
    const result = found.run(args, terminal);
    if (result !== undefined) appendLines([result].flat());
  } catch (error) {
    appendLines(["Command failed: " + error.message]);
  }
}

function glyphFor(character) {
  return fontData.glyphs.get(character) || fontData.glyphs.get("?");
}
const dosColors = [
  "#000000", "#0000AA", "#00AA00", "#00AAAA", "#AA0000", "#AA00AA", "#AA5500", "#AAAAAA",
  "#555555", "#5555FF", "#55FF55", "#55FFFF", "#FF5555", "#FF55FF", "#FFFF55", "#FFFFFF",
];
const blocks = "████▓▓▒▒░░";
const entryCells = blocks.length + 4; // label, space, blocks, gap
function paletteColumns(width, scale) {
  const advance = (glyphFor("0")?.xadvance || 8) * scale;
  return Math.max(1, Math.min(2, Math.floor(width / (advance * entryCells))));
}
// Block symbols are painted by hand, so the bitmap font doesn't need to include them.
function drawBlock(symbol, x, y, width, height) {
  if (symbol === "█") return ctx.fillRect(x, y, width + 0.5, height);
  const dot = Math.max(1, Math.round(width / 6));
  for (let row = 0; row * dot < height; row++) {
    for (let col = 0; col * dot < width; col++) {
      const sparse = row % 2 === 0 && col % 2 === 0;
      const on = symbol === "░" ? sparse : symbol === "▒" ? (row + col) % 2 === 0 : !sparse;
      if (on) ctx.fillRect(x + col * dot, y + row * dot, Math.min(dot, width - col * dot), Math.min(dot, height - row * dot));
    }
  }
}
function drawPalette(y, width, scale, rowHeight) {
  const advance = (glyphFor("0")?.xadvance || 8) * scale;
  const columns = paletteColumns(width, scale);
  const height = fontData.lineHeight * scale;
  dosColors.forEach((color, i) => {
    const x = (i % columns) * advance * entryCells;
    const top = y + Math.floor(i / columns) * rowHeight;
    drawString(i.toString(16).toUpperCase().padStart(2, "0"), x, top, width, scale, rowHeight);
    ctx.fillStyle = color;
    [...blocks].forEach((symbol, cell) => drawBlock(symbol, x + (cell + 3) * advance, top, advance, height));
    if (i === 0) {
      ctx.strokeStyle = "#555555";
      ctx.strokeRect(x + 3 * advance, top, blocks.length * advance, height);
    }
  });
  return Math.ceil(dosColors.length / columns);
}
function drawString(text, x, y, maxWidth, scale, rowHeight, paint = true) {
  let row = 0;
  let cursorX = x;
  for (const character of text) {
    const glyph = glyphFor(character);
    if (!glyph) continue;
    const advance = glyph.xadvance * scale;
    if (cursorX > 0 && cursorX + advance > maxWidth) {
      row++;
      cursorX = 0;
    }
    if (paint && glyph.width && glyph.height) {
      ctx.drawImage(atlas, glyph.x, glyph.y, glyph.width, glyph.height,
        cursorX + glyph.xoffset * scale,
        y + row * rowHeight + glyph.yoffset * scale,
        glyph.width * scale, glyph.height * scale);
    }
    cursorX += advance;
  }
  return { row, x: cursorX };
}
function draw() {
  if (!fontData || !atlas || !atlas.complete || !screen.clientWidth) return;
  const dpr = window.devicePixelRatio || 1;
  const width = screen.clientWidth;
  const fontSize = Math.max(15, Math.min(26, width * 0.02));
  const scale = fontSize / fontData.lineHeight;
  const rowHeight = fontSize * 1.48;
  let contentRows = 0;
  for (const line of lines) {
    if (line && typeof line === "object" && line.type === "palette") contentRows += Math.ceil(dosColors.length / paletteColumns(width, scale));
    else contentRows += drawString(line, 0, 0, width, scale, rowHeight, false).row + 1;
  }
  const active = prompt + input.value;
  const activeResult = drawString(active, 0, 0, width, scale, rowHeight, false);
  const visibleRows = Math.max(1, contentRows + activeResult.row + 1);
  const height = Math.max(screen.clientHeight, Math.ceil(visibleRows * rowHeight + 8));
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  ctx.globalAlpha = 0.92;
  let row = 0;
  for (const line of lines) {
    if (line && typeof line === "object" && line.type === "palette") row += drawPalette(row * rowHeight, width, scale, rowHeight);
    else {
      const result = drawString(line, 0, row * rowHeight, width, scale, rowHeight);
      row += result.row + 1;
    }
  }
  const inputY = row * rowHeight;
  drawString(active, 0, inputY, width, scale, rowHeight);
  const caret = prompt.length + (input.selectionStart ?? input.value.length);
  const inputResult = drawString(active.slice(0, caret), 0, inputY, width, scale, rowHeight, false);
  const cell = glyphFor(">" );
  const cursorWidth = Math.max(5, (cell?.xadvance || 8) * scale * 0.58);
  const cursorHeight = fontData.lineHeight * scale * 0.72;
  if (inputResult.x + cursorWidth > width) {
    inputResult.x = 0;
    inputResult.row++;
  }
  cursor.style.left = inputResult.x + "px";
  cursor.style.top = inputY + inputResult.row * rowHeight + fontData.lineHeight * scale * 0.08 + "px";
  cursor.style.width = cursorWidth + "px";
  cursor.style.height = cursorHeight + "px";
  ctx.globalAlpha = 1;
}
function scheduleDraw() {
  if (redrawQueued) return;
  redrawQueued = true;
  requestAnimationFrame(() => { redrawQueued = false; draw(); });
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const raw = input.value;
  input.value = "";
  execute(raw);
  scrollToPrompt();
});
input.addEventListener("input", () => { draw(); scrollToPrompt(); });
input.addEventListener("keyup", scheduleDraw);
document.addEventListener("selectionchange", scheduleDraw);
function setInput(value) {
  input.value = value;
  input.setSelectionRange(value.length, value.length);
  draw();
  scrollToPrompt();
}
input.addEventListener("keydown", event => {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (historyIndex > 0) setInput(history[--historyIndex]);
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    historyIndex = Math.min(historyIndex + 1, history.length);
    setInput(history[historyIndex] ?? "");
  } else if (event.key === "Escape") {
    event.preventDefault();
    historyIndex = history.length;
    setInput("");
  }
});
// Typing anywhere goes to the prompt.
document.addEventListener("keydown", event => {
  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) input.focus();
});
// Tapping the terminal opens the phone keyboard, including after it was dismissed.
document.querySelector(".terminal").addEventListener("click", () => {
  input.blur();
  input.focus({ preventScroll: true });
  scrollToPrompt();
});
// Shrink the terminal to the area above the on-screen keyboard.
function fitToViewport() {
  const view = window.visualViewport;
  if (!view || view.scale > 1.01) return; // leave pinch-zoom alone
  document.documentElement.style.setProperty("--view-height", view.height + "px");
  document.documentElement.style.setProperty("--view-top", view.offsetTop + "px");
  draw();
  scrollToPrompt();
}
window.visualViewport?.addEventListener("resize", fitToViewport);
window.visualViewport?.addEventListener("scroll", fitToViewport);
fitToViewport();
window.addEventListener("resize", scheduleDraw);
new ResizeObserver(scheduleDraw).observe(screen);
async function start() {
  try {
    const response = await fetch("./uploads/dos.xml");
    if (!response.ok) throw new Error("Font metrics request failed: " + response.status);
    const xmlText = await response.text();
    const xml = new DOMParser().parseFromString(xmlText, "application/xml");
    if (xml.querySelector("parsererror")) throw new Error("Invalid DOS font metrics XML");
    const common = xml.querySelector("common");
    const glyphs = Array.from(xml.querySelectorAll("chars char"), node => {
      const glyph = {};
      for (const name of ["x", "y", "width", "height", "xoffset", "yoffset", "xadvance"]) glyph[name] = Number(node.getAttribute(name));
      return [String.fromCodePoint(Number(node.getAttribute("id"))), glyph];
    });
    fontData = { lineHeight: Number(common.getAttribute("lineHeight")), glyphs: new Map(glyphs) };
    atlas = new Image();
    atlas.src = "./uploads/dos.png";
    await atlas.decode();
    for (const line of lines) announceLine(line);
    draw();
    window.websim?.screenshotReady?.();
    input.focus();
  } catch (error) {
    console.error("Could not load DOS bitmap font:", error);
    const message = document.createElement("p");
    message.setAttribute("role", "alert");
    message.textContent = "The DOS font didn’t load. Check that uploads/dos.xml and uploads/dos.png exist, serve this folder over HTTP, then reload.";
    screen.replaceChildren(message);
  }
}
start();
