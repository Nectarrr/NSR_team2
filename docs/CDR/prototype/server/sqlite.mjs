import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function openDatabase(path) {
  const sql=new DatabaseSync(path);
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  if(!sql.prepare("SELECT 1 FROM sqlite_master WHERE name='cases'").get()){
    sql.exec('BEGIN;'+readFileSync(new URL('../drizzle/0000_dispatch.sql',import.meta.url),'utf8')+'COMMIT;');
  }
  if(!sql.prepare("SELECT 1 FROM pragma_table_info('requests') WHERE name='history'").get()){
    sql.exec(readFileSync(new URL('../drizzle/0001_request_history.sql',import.meta.url),'utf8'));
  }
  return {
    prepare(query) {
      const statement=sql.prepare(query);
      function bind(args) {
        return {
          bind:(...next)=>bind(next),
          first:()=>statement.get(...args),
          run:()=>({meta:statement.run(...args)}),
          execute:()=>({results:statement.all(...args)}),
        };
      }
      return bind([]);
    },
    batch(statements) {
      sql.exec('BEGIN');
      try {
        const results=statements.map(statement=>statement.execute());
        sql.exec('COMMIT');
        return results;
      }catch(error){sql.exec('ROLLBACK');throw error;}
    },
    close:()=>sql.close()
  };
}
