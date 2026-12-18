import fs from 'node:fs';
import assert from 'node:assert/strict';
import postcss from 'postcss';
const sheet=postcss.parse(fs.readFileSync('app/design-system.css','utf8'));
const palette=selector=>{const rule=sheet.nodes.find(n=>n.type==='rule'&&n.selector===selector);assert(rule);return Object.fromEntries(rule.nodes.filter(n=>n.type==='decl'&&n.prop.startsWith('--')).map(n=>[n.prop,n.value]));};
const base=palette(':root'),themes={light:base,dark:{...base,...palette('.dark')}};
function resolve(p,key){const v=p[key];assert(v,`Missing ${key}`);return v.startsWith('var(')?resolve(p,v.slice(4,-1)):v;}
function luminance(hex){assert.match(hex,/^#[\da-f]{6}$/i);return hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
const pairs=[['--foreground','--background'],['--foreground','--card'],['--muted-foreground','--background'],['--muted-foreground','--card'],['--subtle-foreground','--card'],['--primary','--card'],['--primary-foreground','--primary'],['--accent-foreground','--accent'],['--on-action','--action-fill'],...['success','warning','danger','purple','teal'].flatMap(n=>[['--'+n,'--'+n+'-soft'],['--on-accent','--'+n+'-solid']])];
for(const [mode,p] of Object.entries(themes))for(const [fg,bg]of pairs){const a=luminance(resolve(p,fg)),b=luminance(resolve(p,bg)),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);assert(ratio>=4.5,`${mode} ${fg} on ${bg}: ${ratio.toFixed(2)} is below 4.5:1`);}
console.log('PASS light/dark text, secondary labels, actions, selections and semantic statuses meet 4.5:1 contrast');
