import inventory from './inventory.json' with {type:'json'};

// Reviewed discovery metadata, not authorization. Runtime adapters and the server
// engine enforce source access, explicit grants, identity, fields and lifecycle.
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
export const sharingInventory=freeze(inventory);
const records=new Map(sharingInventory.records.map(record=>[record.type,record]));
export function sharingPolicy(type){return records.get(type)||null;}
export function authorizeExternalSharing(){
 return Object.freeze({allowed:false,reason:'Registry metadata cannot authorize access. Use the server collaboration engine.'});
}
