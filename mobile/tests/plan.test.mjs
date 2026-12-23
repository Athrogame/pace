import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatDuration,markDone,previewMode,remainingMinutes,samplePlan} from '../src/plan.ts';
import {checkPublicConfiguration} from '../src/contracts.ts';

test('sample task completion reduces remaining minutes without mutation',()=>{
  const before=remainingMinutes(samplePlan.blocks);
  const done=markDone(samplePlan.blocks,'english');
  assert.equal(before,120);
  assert.equal(remainingMinutes(done),75);
  assert.equal(samplePlan.blocks[0].completed,false);
  assert.equal(remainingMinutes(markDone(done,'english')),120);
});
test('preview check-in responds to rest, energy and stress',()=>{
  assert.equal(previewMode({sleepMinutes:360,energy:4,stress:1}),'recovery');
  assert.equal(previewMode({sleepMinutes:540,energy:5,stress:1}),'push');
  assert.equal(previewMode({sleepMinutes:480,energy:3,stress:2}),'steady');
  assert.equal(formatDuration(510),'8h 30m');
});
test('configuration probe sends no credentials or personal data',async()=>{
  const fake = async (url, init) => {
    assert.equal(String(url),'https://pace-athrogame.vercel.app/auth/config');
    assert.equal(init?.credentials,'omit');
    assert.equal(init?.method,'GET');
    return new Response(JSON.stringify({google_client_id:'test'}),{status:200});
  };
  assert.deepEqual(await checkPublicConfiguration(undefined,fake),{reachable:true,googleConfigured:true});
  await assert.rejects(()=>checkPublicConfiguration('http://example.com',fake),/HTTPS/);
});
