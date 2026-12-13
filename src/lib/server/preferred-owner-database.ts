import {DatabaseSync} from "node:sqlite";
import {isAbsolute} from "node:path";
import {statSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {emptySelectedCategoryState,type SelectedCategoryState} from "../workbench/selected-category-contract";
import type {PreferredPublicationBook,PublicationPlan,PublicationResult} from "../workbench/preferred-publication-batch";

export type PreferredOwnerState={categories:SelectedCategoryState;book:PreferredPublicationBook};
export type StoredPreview={id:string;actorId:string;expiresAt:number;plan:PublicationPlan;results:PublicationResult[]|null};
const schema=`
 CREATE TABLE IF NOT EXISTS preferred_owner_state (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), revision INTEGER NOT NULL CHECK(revision>=0),
 payload TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS preferred_owner_preview (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
 plan TEXT NOT NULL, results TEXT
 );
 CREATE TABLE IF NOT EXISTS preferred_owner_audit (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL,
 created_at INTEGER NOT NULL, previous_revision INTEGER NOT NULL,
 next_revision INTEGER NOT NULL, details TEXT NOT NULL
 );
`;
const initial:PreferredOwnerState={categories:emptySelectedCategoryState,book:{revision:0,rows:[]}};
const validActor=(id:string)=>typeof id==="string"&&id.trim()===id&&id.length>0&&id.length<=128;

/** Explicit installation only. Use a dedicated persistent volume, not a temporary
 * file or a browser store. This storage is for the Shuomi preferred owner only. */
export function initializePreferredOwnerDatabase(path:string){
 if(!isAbsolute(path))throw Error("Absolute persistent database path required");
 const db=new DatabaseSync(path);
 try{
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
  db.exec("BEGIN IMMEDIATE");
  try{db.exec(schema);db.prepare("INSERT OR IGNORE INTO preferred_owner_state(singleton,revision,payload) VALUES(1,0,?)").run(JSON.stringify(initial));db.exec("COMMIT")}
  catch(error){db.exec("ROLLBACK");throw error}
 }finally{db.close()}
}

/** The caller must enforce platform permission and acquire authoritative product,
 * supplier, price, inventory and fulfillment facts. No HTTP route may accept
 * those facts from the browser. All owner writes use this transaction boundary. */
export class PreferredOwnerDatabase{
 private readonly db:DatabaseSync;
 constructor(path:string){
  if(!isAbsolute(path))throw Error("Absolute persistent database path required");
  // Runtime never initializes the schema.
  if(!statSync(path).isFile())throw Error("Preferred owner database unavailable");
  this.db=new DatabaseSync(path,{open:false});
  this.db.open();
  try{this.db.exec("PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;");this.read()}
  catch(error){this.db.close();throw error}
 }
 close(){this.db.close()}
 read():{revision:number;state:PreferredOwnerState}{
  const row=this.db.prepare("SELECT revision,payload FROM preferred_owner_state WHERE singleton=1").get();
  if(!row||typeof row.revision!=="number"||typeof row.payload!=="string")throw Error("Preferred owner database unavailable");
  const state=JSON.parse(row.payload) as PreferredOwnerState;
  if(!state.categories||!state.book||!Array.isArray(state.categories.categories)||!Array.isArray(state.categories.assignments)||!Array.isArray(state.book.rows)||!Number.isSafeInteger(state.categories.revision)||!Number.isSafeInteger(state.book.revision))throw Error("Invalid preferred owner state");
  return {revision:row.revision,state};
 }
 /** Reads and writes occur on the same SQLite connection. Callback must be synchronous;
  * external source adapters must arrange a consistent version check before commit. */
 transaction<T>(actorId:string,action:string,expectedRevision:number,run:(tx:PreferredOwnerTransaction,state:PreferredOwnerState)=>{state:PreferredOwnerState;value:T;details:unknown}):T{
  if(!validActor(actorId)||!action||action.length>80)throw Error("Invalid trusted actor or operation");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const current=this.read();
   if(current.revision!==expectedRevision)throw Error("Preferred owner revision conflict");
   const tx=new PreferredOwnerTransaction(this.db,actorId);
   let next: {state:PreferredOwnerState;value:T;details:unknown};
   try{next=run(tx,current.state)}finally{tx.finish()}
   if(!next||!next.state)throw Error("Invalid transaction result");
   const payload=JSON.stringify(next.state);
   const updated=this.db.prepare("UPDATE preferred_owner_state SET revision=?,payload=? WHERE singleton=1 AND revision=?").run(current.revision+1,payload,current.revision);
   if(updated.changes!==1)throw Error("Preferred owner revision conflict");
   this.db.prepare("INSERT INTO preferred_owner_audit VALUES(?,?,?,?,?,?,?)").run(randomUUID(),actorId,action,Date.now(),current.revision,current.revision+1,JSON.stringify(next.details??null));
   this.db.exec("COMMIT");return next.value;
  }catch(error){this.db.exec("ROLLBACK");throw error}
 }
}
export class PreferredOwnerTransaction{
 private active=true;
 constructor(private db:DatabaseSync,private actorId:string){}
 finish(){this.active=false}
 private check(){if(!this.active)throw Error("Transaction closed")}
 savePreview(plan:PublicationPlan,now:number,ttlMs=300000):string{
  this.check();
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>900000)throw Error("Invalid preview expiry");
  const id=randomUUID();
  this.db.prepare("INSERT INTO preferred_owner_preview(id,actor_id,expires_at,plan) VALUES(?,?,?,?)").run(id,this.actorId,now+ttlMs,JSON.stringify(plan));
  return id;
 }
 readPreview(id:string):StoredPreview{
  this.check();
  const row=this.db.prepare("SELECT * FROM preferred_owner_preview WHERE id=? AND actor_id=?").get(id,this.actorId);
  if(!row||typeof row.plan!=="string"||typeof row.expires_at!=="number")throw Error("Preview unavailable");
  return {id,actorId:this.actorId,expiresAt:row.expires_at,plan:JSON.parse(row.plan),results:typeof row.results==="string"?JSON.parse(row.results):null};
 }
 saveResults(id:string,results:PublicationResult[],now:number){
  const preview=this.readPreview(id);
  if(preview.results!==null||preview.expiresAt<=now)throw Error("Preview expired or already executed");
  if(results.length!==preview.plan.lines.length||new Set(results.map(r=>r.productId)).size!==results.length||results.some(r=>!preview.plan.lines.some(l=>l.productId===r.productId)))throw Error("Preview result mismatch");
  const changed=this.db.prepare("UPDATE preferred_owner_preview SET results=? WHERE id=? AND actor_id=? AND results IS NULL").run(JSON.stringify(results),id,this.actorId);
  if(changed.changes!==1)throw Error("Preview already executed");
 }
}
