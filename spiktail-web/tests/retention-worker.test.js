import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runRetention } from '../server/retention-worker.js';

function fixture(current={provider_id:null,delivered_at:null}){
  const calls=[],updates=[];
  const job={user_id:'disposable',activity_at:'2026-01-01T00:00:00Z',stage:1,email:'disposable@example.invalid',suspension_at:'2026-07-01T00:00:00Z'};
  const db={
    async rpc(name,args){
      calls.push({name,args});
      const data={retention_report:{warningEligible:1},retention_tick:{suspended:0,purged:0},claim_retention_notices:[job],take_rate:true}[name];
      assert.notEqual(data,undefined);
      return {data,error:null};
    },
    from(table){
      assert.equal(table,'retention_notices');
      const query={eq(){return query;},select(){return query;},async maybeSingle(){return {data:current,error:null};},update(value){updates.push(value);return query;},then(resolve,reject){return Promise.resolve({data:null,error:null}).then(resolve,reject);}};
      return query;
    }
  };
  const env={RETENTION_MODE:'suspend',APP_ORIGIN:'https://example.invalid',MAIL_FROM:'Spiketail <sender@example.invalid>',RETENTION_RESEND_API_KEY:'fake-test-key'};
  return {db,env,calls,updates};
}

test('retention report mode never sends, claims notices or changes accounts',async()=>{
  const f=fixture();
  delete f.env.RETENTION_MODE;
  const result=await runRetention({...f,fetchImpl:()=>{throw new Error('Unexpected network call');}});
  assert.equal(result.mode,'report');
  assert.deepEqual(f.calls.map(c=>c.name),['retention_report']);
  assert.deepEqual(f.updates,[]);
});

test('retention send stores provider ID without treating acceptance as delivery',async()=>{
  const f=fixture();
  const result=await runRetention({...f,fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.method,'POST');
    const body=JSON.parse(options.body);
    assert.equal(body.to,'disposable@example.invalid');
    assert.equal(body.reply_to,'support@spiketailtasks.com');
    assert.match(body.text,/https:\/\/example.invalid\//);
    assert.ok(options.headers['Idempotency-Key']);
    return Response.json({id:'test-provider-id'});
  }});
  assert.deepEqual(f.updates,[{provider_id:'test-provider-id'}]);
  assert.deepEqual(result.counts,{sent:1,delivered:0,errors:0});
  assert.equal(f.calls.find(c=>c.name==='retention_tick').args.p_purge,false);
});

test('retention confirms delivery only after retrieving a delivered provider status',async()=>{
  const f=fixture({provider_id:'test-provider-id',delivered_at:null});
  const now=new Date('2026-11-07T18:00:00Z');
  const result=await runRetention({...f,now,fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails/test-provider-id');
    assert.equal(options.method,undefined);
    return Response.json({last_event:'delivered'});
  }});
  assert.deepEqual(f.updates,[{delivered_at:now.toISOString()}]);
  assert.equal(result.counts.delivered,1);
});

test('retention failed delivery blocks automatic retries without marking delivery',async()=>{
  const f=fixture({provider_id:'test-provider-id',delivered_at:null});
  const result=await runRetention({...f,fetchImpl:async()=>Response.json({last_event:'bounced'})});
  assert.deepEqual(f.updates,[{next_attempt:'infinity'}]);
  assert.equal(result.counts.delivered,0);
  assert.equal(result.counts.errors,1);
});

test('retention rejected send cannot create a delivered notice',async()=>{
  const f=fixture();
  const result=await runRetention({...f,fetchImpl:async()=>Response.json({error:'rejected'},{status:401})});
  assert.deepEqual(f.updates,[]);
  assert.equal(result.counts.errors,1);
  assert.equal(result.counts.sent,0);
});
