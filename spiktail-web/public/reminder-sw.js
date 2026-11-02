// Notification delivery only. Never cache account pages, responses, or credentials.
self.addEventListener('push',event=>event.waitUntil((async()=>{
  let message;try{message=event.data.json();}catch{return;}
  if(!message||!Number.isFinite(message.expiresAt)||message.expiresAt<Date.now())return;
  if(message.deviceId){
    // Recheck the session: a queued push must not expose data after logout.
    try{const response=await fetch(`/api/reminders/device-status?id=${encodeURIComponent(message.deviceId)}`,{credentials:'same-origin',cache:'no-store'});if(!response.ok)return;const status=await response.json();if(!status.allowed)return;if(status.hideDetails){message.title='Spiketail reminder';message.body='An event reminder is ready. Open Spiketail to view it.';}}catch{return;}
  }
  await self.registration.showNotification(message.title||'Spiketail reminder',{body:message.body||'',icon:'/pwa-192.png',badge:'/pwa-192.png',tag:message.id,data:{date:message.date,eventId:message.eventId},renotify:false});
})()));
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const day=event.notification.data?.date;
  const path=/^\d{4}-\d{2}-\d{2}$/.test(day)?`/?reminderDate=${day}`:'/';
  event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});const existing=windows.find(client=>new URL(client.url).origin===self.location.origin&&!new URL(client.url).pathname.startsWith('/try'));if(existing){await existing.navigate(path);await existing.focus();}else await self.clients.openWindow(path);})());
});
self.addEventListener('message',event=>{
  if(event.data?.type==='CLEAR_REMINDERS')event.waitUntil(self.registration.getNotifications().then(list=>Promise.all(list.map(n=>n.close()))));
});
