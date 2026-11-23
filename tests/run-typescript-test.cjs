// Run TypeScript imports through the repository's installed compiler; no browser or network.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const cache=new Map();
function source(file){return ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});}
function requireFrom(file,name){if(!name.startsWith('.'))return require(name);let target=path.resolve(path.dirname(file),name);if(!fs.existsSync(target))target+='.ts';if(target.endsWith('.ts')){if(cache.has(target))return cache.get(target);const module={exports:{}};cache.set(target,module.exports);new Function('exports','require','module',source(target))(module.exports,n=>requireFrom(target,n),module);return module.exports;}return require(target);}
const file=path.resolve(process.argv[2]);const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
new AsyncFunction('exports','require',source(file))({},n=>requireFrom(file,n)).catch(e=>{console.error(e);process.exitCode=1;});
