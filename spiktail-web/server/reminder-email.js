const EMAIL_CODES=new Set(['validation_error','authentication_error','authorization_error','missing_api_key','invalid_api_key','suspended_api_key','restricted_api_key','invalid_from_address','invalid_idempotency_key','invalid_idempotent_request','concurrent_idempotent_requests','missing_required_field','invalid_parameter','unprocessable_entity','rate_limit_exceeded','daily_quota_exceeded','monthly_quota_exceeded','application_error','internal_server_error','api_error','security_error']);
const EMAIL_REASONS=new Set(['sender_domain_not_verified','invalid_api_key','testing_recipient_restriction','key_restriction','invalid_sender','invalid_recipient','invalid_subject','invalid_body','unknown']);
export function safeEmailFailure(error){
  return {provider:'resend',statusCode:Number.isInteger(error?.statusCode)&&error.statusCode>=400&&error.statusCode<=599?error.statusCode:0,code:EMAIL_CODES.has(error?.providerCode)?error.providerCode:'unknown',reason:EMAIL_REASONS.has(error?.safeReason)?error.safeReason:'unknown'};
}
async function emailError(response){
  let body;try{body=await response.json();}catch{body={};}
  const code=EMAIL_CODES.has(body?.name)?body.name:'unknown';
  // Interpret known phrases into fixed labels; never retain the provider's raw
  // message, which can contain recipient addresses, domains or submitted values.
  const message=typeof body?.message==='string'?body.message:'';
  let reason='unknown';
  if(/domain[^\n]*not verified/i.test(message))reason='sender_domain_not_verified';
  else if(/(?:api key is invalid|invalid api key)/i.test(message))reason='invalid_api_key';
  else if(/(?:testing emails|only send[^\n]*own email)/i.test(message))reason='testing_recipient_restriction';
  else if(/restricted[^\n]*(?:key|domain)|key[^\n]*restricted/i.test(message))reason='key_restriction';
  else if(code==='invalid_from_address'||/\bfrom\b/i.test(message)&&/\b(?:invalid|required|missing|must|format)\b/i.test(message))reason='invalid_sender';
  else if(/\b(?:to|recipient)\b/i.test(message)&&/\b(?:invalid|required|missing|must|format)\b/i.test(message))reason='invalid_recipient';
  else if(/\bsubject\b/i.test(message)&&/\b(?:invalid|required|missing|must)\b/i.test(message))reason='invalid_subject';
  else if(/\b(?:html|text)\b/i.test(message)&&/\b(?:invalid|required|missing|must)\b/i.test(message))reason='invalid_body';
  return Object.assign(new Error('Reminder email delivery failed.'),{provider:'resend',statusCode:response.status,providerCode:code,safeReason:reason,retryable:response.status===429||response.status>=500||response.status===409&&code==='concurrent_idempotent_requests'});
}
export function emailSender(env,fetchImpl=fetch){
  const origin=new URL(env.APP_ORIGIN).origin;
  return async(address,event,id)=>{
    const response=await fetchImpl('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`reminder/${id}`},body:JSON.stringify({from:env.MAIL_FROM,to:address,subject:'Your Spiketail event reminder',text:`${event.title}\n${event.date} at ${event.start} (${event.timeZone})\n\nOpen Spiketail: ${origin}/?reminderDate=${event.date}\n\nManage or turn off email reminders: ${origin}/settings?section=notifications`}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw await emailError(response);
  };
}
