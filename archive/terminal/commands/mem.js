import Command from "./command.js";

export default class MemoryCommand extends Command {
  constructor() {
    super("memory", "Show available memory", ["mem"]);
  }

  run() {
    let a = 4;
    let b = 6;
    for (let c = 1; c < 23; c++) {
      const d = a;
      a = a + b;
      b = d;
    }
    return [`Available Memory = ${a}`];
  }
}