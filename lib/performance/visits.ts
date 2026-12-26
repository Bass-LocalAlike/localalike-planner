export const visitSchema = `CREATE TABLE IF NOT EXISTS performance_program_day(
 day TEXT NOT NULL, slug TEXT NOT NULL, views INTEGER NOT NULL, seconds INTEGER NOT NULL,
 deep INTEGER NOT NULL, PRIMARY KEY(day,slug))`;
export const recordVisit = `INSERT INTO performance_program_day(day,slug,views,seconds,deep)
 VALUES(?,?,1,?,?) ON CONFLICT(day,slug) DO UPDATE SET
 views=views+1,seconds=seconds+excluded.seconds,deep=deep+excluded.deep`;
export type Visit = {slug:string;views:number;seconds:number;deep:number};
