import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,readFile,readdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hostedBackup } from '../scripts/hosted-backup.mjs';

const recipient='age1'+'q'.repeat(58);
async function fixture(t,failAt){
  const root=await mkdtemp(join(tmpdir(),'hosted-backup-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const calls=[];
  const run=async(command,args)=>{
    calls.push({command,args});
    if(command===failAt)throw new Error('secret value and private customer data');
    if(command==='npx'&&args.includes('query'))return 'Target: test\n'+JSON.stringify({rows:[]});
    if(command==='npx')await writeFile(args[args.indexOf('--file')+1],'fixture SQL');
    if(command==='tar')await writeFile(args[1],'fixture archive');
    if(command==='age')await writeFile(args[args.indexOf('--output')+1],'fixture encrypted bytes');
    return '';
  };
  return {root,run,calls,recipient,authenticated:true};
}
test('hosted backup retains only encrypted outputs and an independent ledger',async t=>{
  const f=await fixture(t);
  await hostedBackup(f);
  assert.deepEqual(await readdir(f.root),['encrypted']);
  assert.deepEqual((await readdir(join(f.root,'encrypted'))).sort(),['database.tar.gz.age','deletions.json.age']);
  const dumps=f.calls.filter(c=>c.command==='npx'&&c.args.includes('dump'));
  assert.equal(dumps.length,3);
  assert.ok(dumps[2].args.includes('storage.buckets_vectors'));
  assert.ok(dumps[2].args.includes('storage.vector_indexes'));
  assert.ok(f.calls.filter(c=>c.command==='npx'&&c.args.includes('query')).every(c=>c.args.includes('--read-only')));
});
test('failed full backup preserves the encrypted ledger and suppresses provider output',async t=>{
  const f=await fixture(t,'tar');
  await assert.rejects(()=>hostedBackup(f),error=>error.message==='Backup failed during archive. Private provider output was suppressed.');
  assert.deepEqual(await readdir(f.root),['encrypted']);
  assert.deepEqual(await readdir(join(f.root,'encrypted')),['deletions.json.age']);
  assert.equal(await readFile(join(f.root,'encrypted','deletions.json.age'),'utf8'),'fixture encrypted bytes');
});
test('hosted backup refuses missing credentials or invalid public recipient before export',async t=>{
  const f=await fixture(t);
  await assert.rejects(()=>hostedBackup({...f,authenticated:false}),/authentication/);
  await assert.rejects(()=>hostedBackup({...f,recipient:'not-a-public-key'}),/public recipient/);
  assert.deepEqual(f.calls,[]);
});
