// Spreadsheet-shaped compatibility boundary for the existing business contract.
// All mutations stay in transaction-local memory; the host commits only after success.
export class DatabaseBook {
 constructor(state,calculate){this.state=structuredClone(state);this.calculate=calculate;this.dirty=false;this.calculating=false;this.sheets=Object.fromEntries(Object.keys(this.state).map(name=>[name,new DatabaseSheet(this,name)]));}
 getSheetByName(name){return this.sheets[name]||null;}
 getId(){return '1v0OKkTFnIgTRttU1cPHg1WL-fUiHCv9n_ZFnyZGSWOA';}
 recompute(){if(this.dirty&&!this.calculating){this.calculating=true;try{if(!this.calculate)throw Error('Database calculator is not configured');this.calculate(this.state);this.dirty=false;}finally{this.calculating=false;}}}
}
class DatabaseSheet {
 constructor(book,name){this.book=book;this.name=name;}
 get data(){return this.book.state[this.name];}
 getLastColumn(){return this.data.headers.length;}
 getLastRow(){return this.data.rows.length+1;}
 getMaxRows(){return Number.MAX_SAFE_INTEGER;}
 insertRowsAfter(){}
 getRange(row,column,height=1,width=1){return new DatabaseRange(this,row,column,height,width);}
 appendRow(row){this.data.rows.push(Array.from({length:this.getLastColumn()},(_,i)=>row[i]??''));this.book.dirty=true;}
}
class DatabaseRange {
 constructor(sheet,row,column,height,width){Object.assign(this,{sheet,row,column,height,width});}
 getValues(){this.sheet.book.recompute();return Array.from({length:this.height},(_,r)=>Array.from({length:this.width},(_,c)=>{const row=this.row+r,col=this.column+c;return row===1?this.sheet.data.headers[col-1]??'':this.sheet.data.rows[row-2]?.[col-1]??'';}));}
 getDisplayValues(){return this.getValues().map(r=>r.map(String));}
 getValue(){return this.getValues()[0][0];}
 getFormulas(){return Array.from({length:this.height},(_,r)=>Array.from({length:this.width},(_,c)=>this.sheet.data.formulas?.[`${this.row+r}:${this.column+c}`]||(this.row+r>1&&this.sheet.data.calculatedFields?.includes(this.sheet.data.headers[this.column+c-1])?this.sheet.data.formulaExpressions?.[this.sheet.data.headers[this.column+c-1]]||'=DATABASE_CALCULATION()':'')));}
 getFormula(){return this.getFormulas()[0][0];}
 getDataValidation(){const list=this.sheet.data.validations?.[`${this.row}:${this.column}`]??this.sheet.data.columnValidations?.[this.column];return list?{getCriteriaType:()=> 'VALUE_IN_LIST',getCriteriaValues:()=>[list]}:null;}
 setValue(value){if(this.row<2||this.column<1||this.column>this.sheet.getLastColumn())throw Error('Invalid database field');while(this.sheet.data.rows.length<this.row-1)this.sheet.data.rows.push(Array(this.sheet.getLastColumn()).fill(''));this.sheet.data.rows[this.row-2][this.column-1]=value;this.sheet.book.dirty=true;return this;}
}
