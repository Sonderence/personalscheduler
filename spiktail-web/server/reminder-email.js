export function emailSender(env,fetchImpl=fetch){
  const origin=new URL(env.APP_ORIGIN).origin;
  return async(address,event,id)=>{
    const response=await fetchImpl('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`reminder/${id}`},body:JSON.stringify({from:env.MAIL_FROM,to:address,subject:'Your Spiketail event reminder',text:`${event.title}\n${event.date} at ${event.start} (${event.timeZone})\n\nOpen Spiketail: ${origin}/?reminderDate=${event.date}\n\nManage or turn off email reminders: ${origin}/settings?section=notifications`}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Reminder email delivery failed.');
  };
}
