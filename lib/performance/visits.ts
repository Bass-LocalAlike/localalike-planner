export const visitSchema = `CREATE TABLE IF NOT EXISTS performance_program_day(
 day TEXT NOT NULL, slug TEXT NOT NULL, views INTEGER NOT NULL, seconds INTEGER NOT NULL,
 deep INTEGER NOT NULL, PRIMARY KEY(day,slug))`;
export const recordVisit = `INSERT INTO performance_program_day(day,slug,views,seconds,deep)
 VALUES(?,?,1,?,?) ON CONFLICT(day,slug) DO UPDATE SET
 views=views+1,seconds=seconds+excluded.seconds,deep=deep+excluded.deep`;
export type Visit = {slug:string;views:number;seconds:number;deep:number};

// Only coarse source buckets can be written. No per-visitor or per-event rows.
export const channels=["Direct / unknown","Internal","Google","Facebook","Instagram","LINE","TikTok","Other search","Other referral","Other campaign"];
export const trafficSchema=`CREATE TABLE IF NOT EXISTS program_traffic_day(
 day TEXT NOT NULL,slug TEXT NOT NULL,source TEXT NOT NULL,views INTEGER NOT NULL,
 first_at TEXT NOT NULL,PRIMARY KEY(day,slug,source))`;
export const countView=`INSERT INTO program_traffic_day(day,slug,source,views,first_at)
 VALUES(?,?,?,1,?) ON CONFLICT(day,slug,source) DO UPDATE SET views=views+1`;
export type Traffic={slug:string;source:string;views:number;since:string};
export type Outcome={slug:string;requests:number;paid:number};
// Use each page's first recorded view as its baseline, excluding historical sales.
export const outcomesSQL=`WITH starts AS (SELECT slug,min(first_at) start FROM program_traffic_day GROUP BY slug)
 SELECT s.slug,
 (SELECT count(*) FROM website_requests r WHERE r.slug=s.slug AND r.created>=cast(strftime('%s',s.start) as integer)*1000+cast(substr(s.start,21,3) as integer)
 AND r.kind IN ('individual','interest','private','corporate')) requests,
 (SELECT count(*) FROM website_orders o WHERE o.trip_slug=s.slug AND o.created_at>=s.start
 AND o.payment='paid' AND o.handling<>'cancelled') paid FROM starts s`;
