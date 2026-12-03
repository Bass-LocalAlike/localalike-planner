import assert from 'node:assert/strict';
import {questionLayout} from '../lib/workforce/question-layout.ts';
const original='[Decision needed] Invitation received. Agenda: Review work. Source Gmail message example. Related existing project candidate confirmed later. Existing Coordinator queue/history checked.\n\nBass decision needed: Should we attend? No registration was made.\n\nCoordinator will collect inputs.\n\nSource: https://example.com/message . Keep audit evidence.';
const q=questionLayout(original);
assert.equal(q.label,'[Decision needed]');assert.equal(q.decisionLabel,'Bass decision needed:');assert.equal(q.decision,'Should we attend?');assert.deepEqual(q.intro,['Invitation received.']);assert.equal(q.remarks.length,1);assert.equal(q.sources.length,1);assert.deepEqual(q.body,['No registration was made.','Coordinator will collect inputs.']);
const words=s=>s.match(/\S+/g).sort();assert.deepEqual(words([q.label,...q.intro,q.decisionLabel,q.decision,...q.body,...q.remarks,...q.sources].join(' ')),words(original),'All original words retained, including source/audit text');
const plain='No explicit decision label. Do not infer approval or invent a question.';assert.deepEqual(questionLayout(plain).intro,[plain]);assert.equal(questionLayout(plain).decision,'');
assert.equal(questionLayout('Bass decision: Confirm scope.').decision,'Confirm scope.');
console.log('PASS question presentation retains source text and separates explicit decisions without inventing answers.');

const embedded=questionLayout('Intro. Agenda: Context.\n\nBass decision needed: Attend? No reply sent. Coordinator will follow up. Source: https://example.com/a . Keep audit.');assert.equal(embedded.sources[0],'Source: https://example.com/a . Keep audit.');assert.deepEqual(embedded.body,['No reply sent.','Coordinator will follow up.']);
