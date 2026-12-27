import Command from "./command.js";

export default class GreetCommand extends Command {
  constructor() {
    super("greet", "Print a friendly greeting");
  }

  run(args) {
    const who = args.join(" ").trim() || "world";
    return ["Hello, " + who + "!"];
  }
}