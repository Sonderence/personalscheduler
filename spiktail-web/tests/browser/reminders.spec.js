import { test, expect } from '@playwright/test';
import { DEFAULT_REMINDER_SETTINGS } from '../../shared/reminders.js';

test.use({timezoneId:'America/Chicago'});
async function fixture(page,tier='pro',initial={}){
  const c={revision:0,settings:{...DEFAULT_REMINDER_SETTINGS,enabled:true,timeZone:'America/Chicago',...initial},device:false,inbox:[],calls:[],data:{events:[],tasks:[],history:[],theme:'Spiketail',importDismissed:true}};
  await page.clock.setFixedTime(new Date('2026-11-02T09:00:00-06:00'));
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname,body=req.method()==='GET'?null:req.postDataJSON();
    c.calls.push({path,body,method:req.method()});
    const json=value=>route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'alex',role:'admin',tier:'pro',effectiveTier:tier});
    if(path==='/api/state'){if(body){c.data=body.data;return json({revision:++c.revision});}return json({data:c.data,revision:c.revision});}
    if(path==='/api/reminders/settings'){if(body){c.settings=body.settings;return json({settings:c.settings});}return json({settings:c.settings,configured:true,pushPublicKey:'B'.repeat(87),deviceEnabled:c.device});}
    if(path==='/api/reminders/device'){c.device=req.method()!=='DELETE';return json({ok:true});}
    if(path==='/api/reminders/inbox'){const reminders=c.inbox.splice(0,3);return json({reminders});}
    if(path==='/api/brief/claim')return json({show:false,day:'2026-11-02'});
    return json({ok:true});
  });
  return c;
}
async function settings(page){await page.goto('/settings?section=notifications');await expect(page.getByRole('heading',{name:'Notifications & reminders',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Save reminder preferences'})).toBeEnabled();}

for(const [tier,limit] of [['free',1],['premium',3],['pro',5]])test(`${tier} event reminders use standard timing controls and cap at ${limit}`,async({page},info)=>{
  const c=await fixture(page,tier,{inApp:true,email:true});await page.goto('/');await expect(page.getByRole('button',{name:'Create event',exact:true})).toBeVisible();
  await expect.poll(()=>c.calls.some(r=>r.path==='/api/reminders/settings')).toBe(true);
  await page.getByRole('button',{name:'Create event',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Add event',exact:true});
  await dialog.getByLabel('Title',{exact:true}).fill('Design review');
  const add=dialog.getByRole('button',{name:'+ Add reminder',exact:true});
  for(let i=1;i<limit;i++)await add.click();await expect(add).toBeDisabled();
  await dialog.getByLabel('Reminder 1 unit',{exact:true}).selectOption('hours');await dialog.getByLabel('Reminder 1 time before',{exact:true}).fill('2');
  if(tier==='free')await expect(dialog.locator('option[value="email"]')).toHaveCount(0);
  else await dialog.getByLabel('Reminder 1 delivery',{exact:true}).selectOption('both');
  if(tier==='pro')await dialog.evaluate(el=>el.scrollTop=0);
  if(tier==='pro')await page.screenshot({path:info.outputPath('event-reminders-pro.png'),fullPage:true});
  await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.events.length).toBe(1);expect(c.data.events[0].reminders).toHaveLength(limit);expect(c.data.events[0].reminders[0].minutes).toBe(120);expect(c.data.events[0].reminderTimeZone).toBe('America/Chicago');
});

test('settings are opt-in, save separately from the calendar, and preserve the existing agenda control',async({page},info)=>{
  const c=await fixture(page);await settings(page);
  for(const name of ['In-app reminders','Device notifications','Email reminders'])await expect(page.getByRole('checkbox',{name,exact:true})).not.toBeChecked();
  await expect(page.getByRole('switch',{name:'Show daily agenda reminder banner'})).toBeChecked();
  await page.getByRole('checkbox',{name:'In-app reminders',exact:true}).check();await page.getByRole('checkbox',{name:'Email reminders',exact:true}).check();await page.getByRole('checkbox',{name:'Quiet hours',exact:true}).check();
  await page.getByRole('button',{name:'Save reminder preferences'}).click();await expect(page.getByText('Reminder preferences saved.',{exact:true})).toBeVisible();
  expect(c.settings.inApp).toBe(true);expect(c.settings.email).toBe(true);expect(c.settings.quietEnabled).toBe(true);expect(c.data.preferences).toBeUndefined();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:info.outputPath('notification-settings.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('notification-settings-mobile.png'),fullPage:true});
});

test('Free email controls are disabled while basic channels and privacy remain available',async({page})=>{
  await fixture(page,'free');await settings(page);
  await expect(page.getByRole('checkbox',{name:'Email reminders · Premium and Pro',exact:true})).toBeDisabled();
  await expect(page.getByRole('checkbox',{name:'In-app reminders',exact:true})).toBeEnabled();
  await expect(page.getByRole('checkbox',{name:'Hide event details in device notifications',exact:true})).toBeEnabled();
});

test('device permission is requested only by Enable, and disconnect affects this device',async({page})=>{
  const c=await fixture(page);
  await page.addInitScript(()=>{
    window.notificationRequests=0;
    Notification.requestPermission=async()=>{window.notificationRequests++;return 'granted';};
    const subscription={toJSON:()=>({endpoint:'https://fcm.googleapis.com/test',keys:{p256dh:'A'.repeat(87),auth:'A'.repeat(22)}}),unsubscribe:async()=>true};
    const registration={pushManager:{getSubscription:async()=>null,subscribe:async()=>subscription}};
    navigator.serviceWorker.register=async()=>registration;
    navigator.serviceWorker.getRegistration=async()=>({...registration,pushManager:{getSubscription:async()=>subscription}});
    Object.defineProperty(navigator.serviceWorker,'ready',{get:()=>Promise.resolve(registration)});
  });
  await settings(page);expect(await page.evaluate(()=>window.notificationRequests)).toBe(0);
  await page.getByRole('button',{name:'Enable on this device',exact:true}).click();await expect(page.getByText('Notifications enabled on this device.',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.notificationRequests)).toBe(1);expect(c.device).toBe(true);expect(c.settings.device).toBe(true);
  await page.getByRole('button',{name:'Send test notification',exact:true}).click();await expect(page.getByText('Test notification sent. Check your system notifications.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Disconnect this device',exact:true}).click();await expect(page.getByText('This device is disconnected. Your other devices are unchanged.',{exact:true})).toBeVisible();expect(c.device).toBe(false);
});

test('quiet reminder cards open the event’s Day view and dismiss without editing it',async({page},info)=>{
  const c=await fixture(page,'pro',{inApp:true});
  c.data.events=[{id:'event',type:'event',title:'Tomorrow’s review',date:'2026-11-03',start:'10:00',end:'11:00',global:false,repeat:'none',description:'',color:'Green'}];
  c.inbox=[{id:'a'.repeat(64),eventId:'event',title:'Tomorrow’s review',date:'2026-11-03',start:'10:00',timeZone:'America/Chicago'}];
  await page.goto('/');const card=page.getByRole('region',{name:'Event and task reminders'});await expect(card).toContainText('Tomorrow’s review');
  await page.screenshot({path:info.outputPath('quiet-event-reminder.png'),fullPage:true});
  await card.getByRole('button',{name:'Open event'}).click();await expect(page.locator('.timeline')).toBeVisible();await expect(page.locator('.daily-agenda')).toContainText('Tuesday, November 3');
  await expect(card.locator('article')).toHaveCount(0);expect(c.data.events[0].title).toBe('Tomorrow’s review');
});

test('logout clears displayed device alerts and unsubscribes this browser without exposing account data',async({page})=>{
  await fixture(page);
  await page.addInitScript(()=>{
    window.clearedReminders=0;window.unsubscribedReminders=0;
    navigator.serviceWorker.getRegistration=async()=>({active:{postMessage:message=>{if(message.type==='CLEAR_REMINDERS')window.clearedReminders++;}},pushManager:{getSubscription:async()=>({unsubscribe:async()=>{window.unsubscribedReminders++;}})}});
  });
  await page.goto('/');await page.getByRole('button',{name:'Alex ▾',exact:true}).click();await page.getByRole('button',{name:'Log out',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.clearedReminders)).toBe(1);await expect.poll(()=>page.evaluate(()=>window.unsubscribedReminders)).toBe(1);
});
test('time-zone dropdowns preserve saved choices and the themed master switch pauses all automatic event reminders',async({page},info)=>{
  const c=await fixture(page,'pro',{inApp:true,email:true,device:true});await settings(page);
  const zone=page.getByRole('combobox',{name:'Reminder preferences time zone',exact:true});await expect(zone).toHaveValue('America/Chicago');await expect(zone.locator('option:checked')).toContainText('This device');
  await zone.selectOption('America/New_York');await page.getByRole('button',{name:'Save reminder preferences'}).click();await expect.poll(()=>c.settings.timeZone).toBe('America/New_York');
  const toggle=page.getByRole('switch',{name:'Event and task reminders',exact:true});await expect(toggle).toBeChecked();await toggle.click();await expect(toggle).not.toBeChecked();await expect.poll(()=>c.settings.enabled).toBe(false);expect(c.settings.email).toBe(true);expect(c.settings.device).toBe(true);expect(c.settings.inApp).toBe(true);
  await expect(page.getByRole('checkbox',{name:'Email reminders',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Enable on this device',exact:true})).toBeDisabled();
  await page.screenshot({path:info.outputPath('event-reminders-paused.png'),fullPage:true});
  await page.reload();await expect(toggle).not.toBeChecked();await expect(zone).toHaveValue('America/New_York');
  await toggle.focus();await page.keyboard.press('Space');await expect(toggle).toBeChecked();await expect.poll(()=>c.settings.enabled).toBe(true);await expect(page.getByRole('checkbox',{name:'Email reminders',exact:true})).toBeChecked();
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.getByRole('button',{name:'Create event',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Add event',exact:true});await expect(dialog.getByRole('combobox',{name:'Reminder time zone',exact:true})).toHaveValue('America/Chicago');await dialog.getByRole('combobox',{name:'Reminder time zone',exact:true}).selectOption('Europe/London');await dialog.getByLabel('Title',{exact:true}).fill('Chosen time zone');await dialog.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.events.at(-1)?.reminderTimeZone).toBe('Europe/London');
});

test('new accounts start with all notifications off and never request browser permission automatically',async({page})=>{
  const c=await fixture(page,'pro',{enabled:false});await settings(page);
  await expect(page.getByRole('switch',{name:'Event and task reminders',exact:true})).not.toBeChecked();
  for(const name of ['In-app reminders','Device notifications','Email reminders']){const input=page.getByRole('checkbox',{name,exact:true});await expect(input).not.toBeChecked();await expect(input).toBeDisabled();}
  expect(c.calls.some(c=>c.path==='/api/reminders/device')).toBe(false);
  await page.getByRole('switch',{name:'Event and task reminders',exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'In-app reminders',exact:true})).toBeEnabled();
  expect(c.settings.inApp).toBe(false);expect(c.settings.email).toBe(false);expect(c.settings.device).toBe(false);
});

for(const paused of [{enabled:false,inApp:true,email:true},{enabled:true,inApp:false,device:false,email:false}])test(`disabled reminder controls stay hidden without erasing saved schedules (${JSON.stringify(paused)})`,async({page})=>{
  const c=await fixture(page,'pro',paused);
  const reminders=[{minutes:10,delivery:'both'}],taskReminder={time:'09:00',timeZone:'America/Chicago',delivery:'both'};
  c.data.events=[{id:'event',title:'Hidden event',date:'2026-11-02',start:'10:00',end:'11:00',description:'',color:'Green',global:false,repeat:'none',reminders,reminderTimeZone:'America/Chicago'}];
  c.data.tasks=[{id:'task',title:'Hidden task',date:'2026-11-02',description:'',global:false,repeat:'none',taskReminder}];
  await page.goto('/');await expect.poll(()=>c.calls.some(r=>r.path==='/api/reminders/settings')).toBe(true);
  await page.getByRole('button',{name:'Create event',exact:true}).click();
  await expect(page.getByRole('group',{name:'Event reminders',exact:true})).toHaveCount(0);await expect(page.getByRole('combobox',{name:'Reminder time zone',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Add task on 2026-11-02',exact:true}).click();await expect(page.getByRole('group',{name:'Task reminder',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('.event').filter({hasText:'Hidden event'}).first().click();const event=page.getByRole('dialog',{name:'Edit event',exact:true});await expect(event.getByRole('group',{name:'Event reminders',exact:true})).toHaveCount(0);await event.getByLabel('Title',{exact:true}).fill('Renamed event');await event.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.events[0].title).toBe('Renamed event');expect(c.data.events[0].reminders).toEqual(reminders);
  await page.getByRole('button',{name:'Edit Hidden task',exact:true}).click();const task=page.getByRole('dialog',{name:'Edit daily task',exact:true});await expect(task.getByRole('group',{name:'Task reminder',exact:true})).toHaveCount(0);await task.getByLabel('Title',{exact:true}).fill('Renamed task');await task.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.tasks[0].title).toBe('Renamed task');expect(c.data.tasks[0].taskReminder).toEqual(taskReminder);
});

for(const channels of [{inApp:true,email:false,expected:['notification']},{inApp:false,email:true,expected:['email']}])test(`item forms show only enabled delivery choices (${channels.expected})`,async({page})=>{
  await fixture(page,'pro',channels);await page.goto('/');await page.getByRole('button',{name:'Create event',exact:true}).click();const event=page.getByRole('dialog',{name:'Add event',exact:true});
  await expect(event.getByRole('combobox',{name:'Reminder 1 delivery',exact:true}).locator('option')).toHaveText(channels.expected.map(x=>x==='email'?'Email':'Notification'));
  await event.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Add task on 2026-11-02',exact:true}).click();const task=page.getByRole('dialog',{name:'Add daily task',exact:true});await task.getByRole('checkbox',{name:'Remind me about this task'}).check();
  await expect(task.getByRole('combobox',{name:'Task reminder delivery',exact:true}).locator('option')).toHaveText(channels.expected.map(x=>x==='email'?'Email':'Notification'));
});

test('delivery channels uses the same theme border as event reminder settings',async({page})=>{
  await fixture(page);await settings(page);
  const delivery=page.getByRole('group',{name:'Delivery channels',exact:true}),events=page.getByRole('group',{name:'Event reminders',exact:true});
  expect(await delivery.evaluate(el=>getComputedStyle(el).borderTopColor)).toBe(await events.evaluate(el=>getComputedStyle(el).borderTopColor));
});

test('daily tasks opt into a local reminder and preserve it through editing and removal',async({page},info)=>{
  const c=await fixture(page,'pro',{inApp:true,email:true});await page.goto('/');
  await page.getByRole('button',{name:'Add task on 2026-11-02',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Add daily task',exact:true});
  await expect(dialog.getByRole('checkbox',{name:'Remind me about this task'})).not.toBeChecked();
  await dialog.getByLabel('Title',{exact:true}).fill('Read proposal');
  await dialog.getByRole('checkbox',{name:'Remind me about this task'}).check();
  await dialog.getByLabel('Task reminder time',{exact:true}).fill('14:30');
  await dialog.getByRole('combobox',{name:'Task reminder time zone',exact:true}).selectOption('America/New_York');
  await dialog.getByRole('combobox',{name:'Task reminder delivery',exact:true}).selectOption('both');
  await page.setViewportSize({width:1280,height:1100});await dialog.getByLabel('Title',{exact:true}).focus();await page.screenshot({path:info.outputPath('task-reminder.png'),fullPage:true});
  await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.tasks.length).toBe(1);expect(c.data.tasks[0].taskReminder).toEqual({time:'14:30',timeZone:'America/New_York',delivery:'both'});
  await page.getByText('Read proposal',{exact:true}).click();
  const edit=page.getByRole('dialog',{name:'Edit daily task',exact:true});
  await expect(edit.getByLabel('Task reminder time',{exact:true})).toHaveValue('14:30');
  await edit.getByRole('checkbox',{name:'Remind me about this task'}).uncheck();await edit.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.tasks[0].taskReminder).toBe(null);
});

test('global task reminders require a specific date and Free cannot select email',async({page})=>{
  const c=await fixture(page,'free',{inApp:true});await page.goto('/');
  await page.locator('.global-disclosure').getByRole('button',{name:'Task',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Add global task',exact:true});
  await dialog.getByLabel('Title',{exact:true}).fill('Call supplier');await dialog.getByRole('checkbox',{name:'Remind me about this task'}).check();
  await dialog.getByLabel('Task reminder date',{exact:true}).fill('2026-11-05');
  await expect(dialog.locator('option[value="email"]')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.tasks.length).toBe(1);
  expect(c.data.tasks[0].taskReminder.date).toBe('2026-11-05');expect(c.data.tasks[0].taskReminder.delivery).toBe('notification');
});
