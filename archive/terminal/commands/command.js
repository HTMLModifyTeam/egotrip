// Base class for every terminal command.
export default class Command {
  constructor(name, description, aliases = []) {
    this.name = name;
    this.description = description;
    this.aliases = aliases;
  }

  // Return a line, an array of lines, or nothing.
  run(args, terminal) {
    throw new Error(this.name + " has no run() method");
  }
}