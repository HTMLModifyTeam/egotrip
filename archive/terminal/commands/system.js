import Command from "./command.js";

export class HelpCommand extends Command {
  constructor() {
    super("help", "Show this list", ["?"]);
  }

  run(args, terminal) {
    return terminal.commands.map(command => "  " + command.name.toUpperCase().padEnd(11) + command.description);
  }
}

export class ClsCommand extends Command {
  constructor() {
    super("cls", "Clear the screen", ["clear"]);
  }

  run(args, terminal) {
    terminal.clear();
  }
}

export class VerCommand extends Command {
  constructor() {
    super("ver", "Show the MS-DOS version");
  }

  run() {
    return ["", "MS-DOS Version 6.22", ""];
  }
}

export class EchoCommand extends Command {
  constructor() {
    super("echo", "Display a message");
  }

  run(args, terminal) {
    return terminal.text;
  }
}

export class DateCommand extends Command {
  constructor() {
    super("date", "Show the current date");
  }

  run() {
    return new Date().toLocaleDateString();
  }
}

export class TimeCommand extends Command {
  constructor() {
    super("time", "Show the current time");
  }

  run() {
    return new Date().toLocaleTimeString();
  }
}

export class ColorTestCommand extends Command {
  constructor() {
    super("colortest", "Show the 16-color palette");
  }

  run() {
    return ["DOS 16-color palette:", { type: "palette" }];
  }
}