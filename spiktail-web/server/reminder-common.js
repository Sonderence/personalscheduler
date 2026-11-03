import { createHash } from 'node:crypto';
export const deliveryId = (user,r,device='') => createHash('sha256').update(JSON.stringify([user,r.kind==='task'?['task',r.taskId]:r.eventId,r.occurrence,r.minutes,r.due,r.channel,device])).digest('hex');
export const checked = result => {if(result.error)throw Object.assign(new Error('Reminder service unavailable.'),{status:503,code:result.error.code});return result.data;};
export function notificationWorkerPolicy(projectUrl){
  const url=new URL(projectUrl);
  if(url.protocol!=='https:'||!/^([a-z0-9-]+)\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password)throw new Error('Use the hosted Supabase project URL for notifications.');
  return `default-src 'none'; script-src 'self'; connect-src 'self' ${url.origin}; img-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'`;
}
export function serveNotificationWorker(app,{file,projectUrl}){
  app.get('/reminder-sw.js',(req,res)=>{
    res.set('Cache-Control','no-cache');
    res.set('Content-Security-Policy',notificationWorkerPolicy(projectUrl));
    res.type('application/javascript').sendFile(file);
  });
}
