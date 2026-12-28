// node:sqlite, nachgebildet mit sql.js (echtes SQLite, in reines JavaScript übersetzt).
import initSqlJs from "sql.js/dist/sql-asm.js";

const SQL = await initSqlJs();

class Anweisung {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
  }
  all(...werte) {
    const anweisung = this.db.prepare(this.sql);
    try {
      anweisung.bind(werte);
      const zeilen = [];
      while (anweisung.step()) zeilen.push(anweisung.getAsObject());
      return zeilen;
    } finally {
      anweisung.free();
    }
  }
  get(...werte) {
    return this.all(...werte)[0];
  }
  run(...werte) {
    this.db.run(this.sql, werte);
    const [ergebnis] = this.db.exec("SELECT changes(), last_insert_rowid()");
    const [changes, lastInsertRowid] = ergebnis.values[0];
    return { changes, lastInsertRowid };
  }
}

export class DatabaseSync {
  constructor() {
    this.db = new SQL.Database();
  }
  exec(sql) {
    this.db.exec(sql);
  }
  prepare(sql) {
    return new Anweisung(this.db, sql);
  }
  close() {
    this.db.close();
  }
}
