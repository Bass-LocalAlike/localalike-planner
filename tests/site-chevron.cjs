const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const out=path.join(process.cwd(),'outputs','localalike-chevron-test.cjs');esbuild.buildSync({entryPoints:['components/ui/chevron.tsx'],bundle:true,platform:'node',format:'cjs',outfile:out,external:['react','react/jsx-runtime'],jsx:'automatic'});const icons=require(out);
for(const [name,rotation] of [['Right',0],['Left',180],['Down',90],['Up',-90]]){const html=renderToStaticMarkup(React.createElement(icons['Chevron'+name],{size:16,className:'test-ci',color:'currentColor','aria-label':'Test direction'}));assert.match(html,/stroke="currentColor"/);assert.match(html,/stroke-linecap="round"/);assert.match(html,/stroke-linejoin="round"/);assert.match(html,/width="16"/);assert.match(html,/stroke-width="2"/);assert.match(html,/m8 5 8 7-8 7/);assert.match(html,/site-chevron test-ci/);assert.match(html,/aria-label="Test direction"/);assert.doesNotMatch(html,/aria-hidden="true"/);if(rotation)assert.ok(html.includes('rotate('+rotation+' 12 12)'));assert.equal(icons['Chevron'+name],icons['Chevron'+name+'Icon']);}
assert.match(renderToStaticMarkup(React.createElement(icons.ChevronRight)),/aria-hidden="true"/);
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.name.endsWith('.tsx')?[path.join(dir,e.name)]:[]);}
for(const file of [...files('app'),...files('components')])for(const match of fs.readFileSync(file,'utf8').matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]/g))assert.ok(!/\bChevron(?:Right|Left|Down|Up)(?:Icon)?\b/.test(match[1]),file+' must use the shared reference shape');
console.log('PASS shared reference chevrons preserve CI colour, direction, sizing, classes and accessibility; every application/UI chevron uses the shared shape.');
// The CSS image mirrors the React icon for native controls and portal dialogs.
const design=fs.readFileSync('app/design-system.css','utf8');
const images=design.match(/--planner-chevron:url\(.*?\);/g)||[];
assert.ok(images.length);
for(const image of images){
  assert.ok(image.includes("transform='rotate(90 12 12)' d='m8 5 8 7-8 7'"));
  assert.ok(image.includes("stroke-linecap='round' stroke-linejoin='round'"));
}
assert.match(design,/--planner-chevron-size:16px/);
assert.match(design,/details>summary::marker\s*\{content:""\}/);
assert.match(design,/mask:var\(--planner-chevron\)/);
assert.match(design,/background-image:var\(--planner-chevron\)/);
assert.doesNotMatch(fs.readFileSync('app/programs/program-design.css','utf8'),/--planner-chevron-size:/);
