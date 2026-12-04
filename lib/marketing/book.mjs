// Transaction-local compatibility boundary. It never opens a spreadsheet or a URL.
export const decode=v=>v&&typeof v==='object'&&v.$date?new Date(v.$date):v;
export const encode=v=>v instanceof Date?{$date:v.toISOString()}:v;
export function formatDate(date,zone='Asia/Bangkok',pattern='yyyy-MM-dd'){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
 return pattern.replace(/'([^']*)'/g,'$1').replace(/yyyy|MM|dd|HH|mm|ss/g,k=>({yyyy:p.year,MM:p.month,dd:p.day,HH:p.hour,mm:p.minute,ss:p.second}[k]));
}
export class MarketingBook{
 constructor(state,calculate){this.state=structuredClone(state);this.calculate=calculate;this.dirty=false;this.calculating=false;this.sheets=Object.fromEntries(Object.keys(state).map(n=>[n,new MarketingSheet(this,n)]));}
 recompute(){if(this.dirty&&!this.calculating){this.calculating=true;try{this.calculate?.(this);this.dirty=false;}finally{this.calculating=false;}}}
 getId(){return '1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE';}
 getUrl(){return 'https://planner.localalike.com/studio';}
 getSpreadsheetTimeZone(){return 'Asia/Bangkok';}
 getSheetByName(n){return this.sheets[n]||null;}
 getSheets(){return Object.values(this.sheets);}
 getRange(ref){const match=/^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(ref);if(!match)throw Error('Invalid database range');const s=this.getSheetByName((match[1]||match[2]).replace(/''/g,"'"));if(!s)throw Error('Unknown database range');return s.getRange(match[3]);}
 insertSheet(name){if(this.sheets[name])throw Error('Table exists');this.state[name]={headers:[],rows:[],display:{},formulas:{},formats:{},validations:{},columnRules:{},sheetId:Math.max(0,...Object.values(this.state).map(t=>t.sheetId))+1,maxRows:1000,maxColumns:26};this.sheets[name]=new MarketingSheet(this,name);this.dirty=true;return this.sheets[name];}
}
function column(s){return [...s.replace(/\$/g,'')].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);}
class MarketingSheet{
 constructor(book,name){Object.assign(this,{book,name});}
 get data(){return this.book.state[this.name];}
 getName(){return this.name;} getParent(){return this.book;}getSheetId(){return this.data.sheetId;}
 getLastRow(){return this.data.rows.length+1;}getLastColumn(){return this.data.headers.length;}
 getMaxRows(){return Math.max(this.data.maxRows||1000,this.getLastRow());}getMaxColumns(){return Math.max(this.data.maxColumns||26,this.getLastColumn());}
 insertRowsAfter(_,n){this.data.maxRows=this.getMaxRows()+n;this.book.dirty=true;return this;}
 insertColumnsAfter(_,n){this.data.maxColumns=this.getMaxColumns()+n;this.book.dirty=true;return this;}
 getDataRange(){return this.getRange(1,1,this.getLastRow(),this.getLastColumn());}
 getRange(row,col,height=1,width=1){if(typeof row==='string'){const m=/^\$?([A-Z]+)\$?(\d+)?(?::\$?([A-Z]+)\$?(\d+)?)?$/.exec(row);if(!m)throw Error('Unsupported database range '+row);col=column(m[1]);row=Number(m[2]||1);width=column(m[3]||m[1])-col+1;height=m[3]?Number(m[4]||this.getLastRow())-row+1:1;}if(![row,col,height,width].every(n=>Number.isInteger(n)&&n>=1)||height*width>2000000)throw Error('Invalid database range');return new MarketingRange(this,row,col,height,width);}
 appendRow(values){this.getRange(this.getLastRow()+1,1,1,values.length).setValues([values]);return this;}
 setFrozenRows(){return this;}hideColumns(){return this;}hideSheet(){return this;}
}
class MarketingRange{
 constructor(sheet,row,col,height,width){Object.assign(this,{sheet,row,col,height,width});}
 getRow(){return this.row;}getColumn(){return this.col;}getNumRows(){return this.height;}getLastRow(){return this.row+this.height-1;}getSheet(){return this.sheet;}
 getCell(r,c){return this.sheet.getRange(this.row+r-1,this.col+c-1);}
 matrix(fn){return Array.from({length:this.height},(_,r)=>Array.from({length:this.width},(_,c)=>fn(this.row+r,this.col+c)));}
 raw(r,c){return r===1?this.sheet.data.headers[c-1]??'':this.sheet.data.rows[r-2]?.[c-1]??'';}
 getValues(){this.sheet.book.recompute();return this.matrix((r,c)=>decode(this.raw(r,c)));}
 getValue(){return this.getValues()[0][0];}
 getDisplayValues(){this.sheet.book.recompute();return this.matrix((r,c)=>{const key=r+':'+c,v=decode(this.raw(r,c));return this.sheet.data.display?.[key]??(v instanceof Date?formatDate(v,'Asia/Bangkok',this.sheet.data.formats?.[key]?.type==='DATE_TIME'?'yyyy-MM-dd HH:mm:ss':'yyyy-MM-dd'):String(v));});}
 getDisplayValue(){return this.getDisplayValues()[0][0];}
 getFormulas(){return this.matrix((r,c)=>this.sheet.data.formulas?.[r+':'+c]||'');}getFormula(){return this.getFormulas()[0][0];}
 getFormulaR1C1(){return '';}
 getDataValidations(){return this.matrix((r,c)=>{const rule=this.sheet.data.validations?.[r+':'+c]??(r>1?this.sheet.data.columnRules?.[c]:null);if(!rule)return null;const type=rule.condition?.type;return {getCriteriaType:()=>type==='ONE_OF_LIST'?'VALUE_IN_LIST':type==='ONE_OF_RANGE'?'VALUE_IN_RANGE':type,getAllowInvalid:()=>!rule.strict,getCriteriaValues:()=>type==='ONE_OF_RANGE'?[this.sheet.book.getRange(rule.condition.values[0].userEnteredValue.replace(/^=/,''))]:type==='ONE_OF_LIST'?[(rule.condition.values||[]).map(v=>v.userEnteredValue)]:[]};});}
 getDataValidation(){return this.getDataValidations()[0][0];}
 setValues(values){if(values.length!==this.height||values.some(r=>r.length!==this.width))throw Error('Invalid database matrix');for(let r=0;r<this.height;r++)for(let c=0;c<this.width;c++)this.set(this.row+r,this.col+c,values[r][c]);return this;}
 set(r,c,value){const t=this.sheet.data,key=r+':'+c;if(r===1){while(t.headers.length<c)t.headers.push('');t.headers[c-1]=String(value);}else{while(t.rows.length<r-1)t.rows.push(Array(t.headers.length).fill(''));t.rows[r-2][c-1]=encode(value);}delete t.display[key];delete t.formulas[key];this.sheet.book.dirty=true;}
 setValue(v){return this.setValues(this.matrix(()=>v));}
 clearContent(){return this.setValue('');}
 setDataValidation(rule){for(let r=this.row;r<this.row+this.height;r++)for(let c=this.col;c<this.col+this.width;c++)this.sheet.data.validations[r+':'+c]=structuredClone(rule);this.sheet.book.dirty=true;return this;}
 clearDataValidations(){return this.setDataValidation(null);}
 setNumberFormat(){return this;}setNote(){return this;}
 setFormulaR1C1(){throw Error('Formula templates must use the registered database calculator');}
}
