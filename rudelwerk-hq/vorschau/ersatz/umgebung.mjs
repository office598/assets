// Der Kern liest Einstellungen aus process.env; im Browser gibt es keine.
globalThis.process ??= { env: {}, argv: [] };
