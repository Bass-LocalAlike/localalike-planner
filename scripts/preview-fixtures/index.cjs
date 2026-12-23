// Routes GET /api/* to synthetic fixtures. Each area module exports handle(pathname, searchParams) and returns
// a JSON-serialisable body, {__status, body} for a non-200 answer, or undefined when it does not own the path.
const areas=['me','work','requests','pipeline','access','team','notifications','workforce','studio','commerce','surveys','marketing-direction','project-access','approvals','misc'];
const modules=areas.map(name=>{try{return require('./'+name+'.cjs');}catch(error){if(error.code!=='MODULE_NOT_FOUND'||!String(error.message).includes(name+'.cjs'))console.error('[preview] fixture '+name+' failed to load:',error.message);return null;}}).filter(Boolean);
exports.handle=(pathname,params)=>{for(const area of modules){const result=area.handle(pathname,params);if(result!==undefined)return result;}return undefined;};
