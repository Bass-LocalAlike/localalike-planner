import type {KpiRecord} from './model';
export function metricKind(raw:unknown){const name=String(raw||'').trim().toLowerCase();return ({followers:'followers',follower:'followers','page likes':'pageLikes',fans:'pageLikes',views:'views','video views':'views',view:'views',engagement:'interactions',engagements:'interactions',interactions:'interactions',likes:'likes',reactions:'likes',comments:'comments',shares:'shares',saves:'saves',reach:'reach'} as Record<string,string>)[name]||null;}
export function supportsMetaRefresh(r:Pick<KpiRecord,'measurementType'|'values'>){return r.measurementType==='Completion'||metricKind(r.values['Metric Name'])!==null;}
export function manualMetaRecord(r:KpiRecord){return !supportsMetaRefresh(r)&&!r.metaSync?.pending;}
export function metaRefreshError(r:KpiRecord,localError?:string){return manualMetaRecord(r)?undefined:r.metaSync?.error||localError;}
