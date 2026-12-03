/** A compact activity read cannot replace or invalidate the initial/full task read. */
export class WorkforceReadOrder {
 private generation=0;
 private full=false;
 private loaded=false;
 beginFull(replace=false){if(this.full&&!replace)return null;this.full=true;return ++this.generation;}
 finishFull(ticket:number,success:boolean){if(ticket!==this.generation)return false;this.full=false;if(success)this.loaded=true;return true;}
 isCurrent(ticket:number){return ticket===this.generation;}
 beginActivity(){return this.loaded&&!this.full?this.generation:null;}
 acceptsActivity(ticket:number){return this.loaded&&!this.full&&ticket===this.generation;}
 revoke(){this.full=false;this.loaded=false;++this.generation;}
}
