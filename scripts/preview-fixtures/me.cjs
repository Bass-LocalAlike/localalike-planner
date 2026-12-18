// /api/me — the signed-in synthetic owner with edit access to every page key in lib/page-permissions.ts.
const fs=require('fs'),path=require('path');
const {ME}=require('./people.cjs');
function pageKeys(){const source=fs.readFileSync(path.join(process.cwd(),'lib/page-permissions.ts'),'utf8');const block=source.slice(source.indexOf('export const PAGE_KEYS'),source.indexOf('] as const'));return [...block.matchAll(/"([a-z_]+\.[a-z_.]+|overview)"/g)].map(m=>m[1]);}
exports.handle=pathname=>{
 if(pathname!=='/api/me')return undefined;
 return {user:{email:ME.email,displayName:ME.name},role:'owner',permissions:Object.fromEntries(pageKeys().map(key=>[key,'edit'])),ownedProjects:[],editorProjects:[]};
};
