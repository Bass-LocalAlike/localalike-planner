"""Restore only complete connector exports into empty approved TARGET tables.
No encrypted records, no replacements, no source writes. Keeps private row data
outside Git. Fails on any pre-existing mismatch or incomplete export.
"""
import json, os, re, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
CONFIG=ROOT/'cloudflare/wrangler.database-bridge.jsonc'
config=json.loads(CONFIG.read_text())
assert config['account_id']=='0bf56deb1ff5e3c69b08fcf0d83d6d2a'
assert config['d1_databases'][0]['database_id']=='8c478e31-e49f-4854-ba18-55d4bc0077aa'
TABLES=['idea_boards','idea_conversions','idea_positions','idea_scenes','project_shares','sales_action_revisions','sales_action_jobs','tracked_links','tracked_link_clicks','ugc_deliverable_drafts','ugc_record_links']

def command(*args):
    r=subprocess.run(['node','node_modules/wrangler/bin/wrangler.js','d1','execute','localalike-planner-db','--remote','--config',str(CONFIG),*args,'--json'],cwd=ROOT,capture_output=True,text=True)
    if r.returncode: raise RuntimeError('Target database command failed; inspect the private local log before retrying.')
    start=re.search(r'(?m)^\[\s*$',r.stdout)
    if not start:raise RuntimeError('Target returned no structured confirmation; read back before retrying.')
    return json.loads(r.stdout[start.start():])[0]['results']

def literal(value):
    if value is None:return 'NULL'
    if isinstance(value,(int,float)):return str(value)
    if not isinstance(value,str):raise ValueError('Unsupported exported SQL value')
    return "'"+value.replace("'","''")+"'"

def same(a,b):
    key=lambda v:json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)
    return sorted(a,key=key)==sorted(b,key=key)

if __name__=='__main__':
    directory=Path(sys.argv[1]).resolve(strict=True)
    if directory.is_symlink() or 'private' not in directory.parts:raise ValueError('Use the protected private export directory')
    results=[]
    for table in TABLES:
        file=directory/(table+'.json')
        if file.is_symlink():raise ValueError('Symlink export rejected')
        export=json.loads(file.read_text())
        if export.get('complete') is not True:raise ValueError('Incomplete export: '+table)
        columns=export['columns'];rows=export['rows']
        if not columns or any(not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*',column) for column in columns):raise ValueError('Unexpected column identifier')
        if any(set(row)!=set(columns) for row in rows):raise ValueError('Missing exported columns: '+table)
        current=command('--command','SELECT * FROM "'+table+'"')
        if current:
            if not same(current,rows):raise ValueError('Target already contains different records: '+table)
        elif rows:
            sql='\n'.join('INSERT INTO "'+table+'" ('+','.join('"'+c+'"' for c in columns)+') VALUES ('+','.join(literal(row[c]) for c in columns)+');' for row in rows)+'\n'
            path=directory/(table+'.sql');path.write_text(sql);os.chmod(path,0o600)
            command('--file',str(path),'--yes')
        actual=command('--command','SELECT * FROM "'+table+'"')
        if not same(actual,rows):raise ValueError('Read-back mismatch: '+table)
        results.append({'table':table,'count':len(actual),'allFieldsMatch':True})
        print(json.dumps(results[-1]),flush=True)
    report={'completeSourceRestore':False,'sourceStillLive':True,'verifiedTables':results,'pending':['Complete encrypted settings/receipt backup','Uploaded source objects','Final cutover delta capture']}
    (directory/'read-back-report.json').write_text(json.dumps(report,indent=2)+'\n')
    os.chmod(directory/'read-back-report.json',0o600)
