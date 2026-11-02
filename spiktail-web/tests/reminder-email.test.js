import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailSender, safeEmailFailure } from '../server/reminder-email.js';
import { renderReminderEmail } from '../server/reminder-email-template.js';

const env={APP_ORIGIN:'https://spiketailtasks.com',RESEND_API_KEY:'private-test-key',MAIL_FROM:'Spiketail <noreply@example.com>'};
const event={title:'Private appointment',date:'2026-11-02',start:'17:00',timeZone:'America/Chicago'};
test('email request preserves verified recipient routing and stable retry idempotency',async()=>{
  let request;
  await emailSender(env,async(url,options)=>{request={url,...options};return new Response('{}',{status:200});})('private-person@example.com',event,'delivery-id');
  assert.equal(request.url,'https://api.resend.com/emails');assert.equal(request.headers['Idempotency-Key'],'reminder/delivery-id');assert.equal(JSON.parse(request.body).to,'private-person@example.com');
  assert.ok(JSON.parse(request.body).html.includes('Open Spiketail'));assert.ok(JSON.parse(request.body).text.includes('Open Spiketail:'));
});
test('branded email formats event dates, time ranges and overnight events consistently in HTML and plain text',()=>{
  const content=renderReminderEmail({...event,end:'18:30',minutes:10},env.APP_ORIGIN);
  for(const text of ['Monday, November 2, 2026','5:00 PM – 6:30 PM','America/Chicago','10 minutes before']){assert.ok(content.html.includes(text));assert.ok(content.text.includes(text));}
  assert.ok(content.html.includes('role="presentation"'));assert.ok(content.html.includes('Manage email reminders'));
  assert.ok(renderReminderEmail({...event,start:'23:30',end:'00:30',endNextDay:true,minutes:0},env.APP_ORIGIN).text.includes('11:30 PM – 12:30 AM (next day)'));
});
test('email HTML escapes user content and fixes links to the application origin',()=>{
  const content=renderReminderEmail({...event,title:'Review <img src=x onerror="alert(1)"> & plans',date:'2026-11-02" onclick="alert(1)',timeZone:'<script>bad</script>'},env.APP_ORIGIN);
  assert.equal(content.html.includes('<img src=x'),false);assert.equal(content.html.includes('<script>'),false);assert.ok(content.html.includes('&lt;img'));assert.ok(content.html.includes('reminderDate=2026-11-02%22%20onclick%3D%22alert(1)'));assert.ok(content.text.includes('Review <img'));
  assert.throws(()=>renderReminderEmail(event,'javascript:alert(1)'));
});
test('provider refusals expose only allowlisted codes and safe labels, never the raw response',async()=>{
  for(const [status,name,message,reason,retryable] of [[401,'validation_error','API key is invalid private-test-key','invalid_api_key',false],[403,'validation_error','The private.example.com domain is not verified.','sender_domain_not_verified',false],[403,'validation_error','You can only send testing emails to your own email address: private-person@example.com','testing_recipient_restriction',false],[429,'rate_limit_exceeded','private-person@example.com too many requests','unknown',true],[503,'internal_server_error','private server details','unknown',true]]){
    let error;
    try{await emailSender(env,async()=>Response.json({name,message},{status}))('private-person@example.com',event,'delivery-id');}catch(e){error=e;}
    assert.equal(error.retryable,retryable);assert.deepEqual(safeEmailFailure(error),{provider:'resend',statusCode:status,code:name,reason});
    const output=JSON.stringify({message:error.message,diagnostic:safeEmailFailure(error)});for(const secret of [env.RESEND_API_KEY,'private.example.com','private-person@example.com','private server details'])assert.equal(output.includes(secret),false);
  }
});
test('unknown provider fields cannot be echoed into logs',async()=>{
  let error;try{await emailSender(env,async()=>Response.json({name:'private-test-key',message:'private-person@example.com'},{status:400}))('private-person@example.com',event,'delivery-id');}catch(e){error=e;}
  assert.equal(safeEmailFailure(error).code,'unknown');assert.equal(safeEmailFailure({statusCode:'secret',providerCode:'secret',safeReason:'secret'}).statusCode,0);
});
test('field validation reports only the field category and discards submitted values',async()=>{
  for(const [field,reason] of [['from','invalid_sender'],['to','invalid_recipient'],['subject','invalid_subject'],['text','invalid_body']]){
    let error;try{await emailSender(env,async()=>Response.json({name:'validation_error',message:`Invalid \`${field}\` field. private-person@example.com`},{status:422}))('private-person@example.com',event,'delivery-id');}catch(e){error=e;}
    assert.equal(safeEmailFailure(error).reason,reason);assert.equal(JSON.stringify(safeEmailFailure(error)).includes('private-person@example.com'),false);
  }
});
