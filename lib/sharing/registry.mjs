import inventory from './inventory.json' with {type:'json'};

// Planning registry only. Classification must never be used as authorization.
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
export const sharingInventory=freeze(inventory);
const records=new Map(sharingInventory.records.map(record=>[record.type,record]));
export function sharingPolicy(type){return records.get(type)||null;}
export function authorizeExternalSharing(){
 return Object.freeze({allowed:false,reason:'Universal external sharing has not been implemented or enabled.'});
}
