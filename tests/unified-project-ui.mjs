import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const shell=readFileSync('app/page.tsx','utf8');
assert.doesNotMatch(shell,/ProjectWorkspace|project-main-workspace/);
assert.match(shell,/\["Project Management","Studio"[^\]]*\].includes\(activePage\)\?<StudioPage/);
execFileSync(process.execPath,['tests/project-scoped-access.cjs'],{stdio:'inherit'});
