// Documentation captures only: all account/API responses use fictional data.
// Start Vite on 127.0.0.1:5174, then run node scripts/readme-visuals.mjs.
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { makeRecurrence } from '../shared/recurrence.js';
import { ELEMENT_THEMES } from '../shared/tiers.js';

const output=new URL('../docs/readme/',import.meta.url);
await mkdir(output,{recursive:true});
const mark=await readFile(new URL('../public/brand/symbol-mint.svg',import.meta.url),'utf8');
const paths=mark.match(/<path[^>]*\/>/g).join('');
await writeFile(new URL('spiketail-banner.svg',output),`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="300" viewBox="0 0 1280 300" role="img" aria-labelledby="title desc">
<title id="title">Spiketail — Calm the daily buzz.</title><desc id="desc">The approved mint Sway mark beside Spiketail, with the tagline Your calendar and tasks, across your devices. Private beta.</desc>
<rect width="1280" height="300" rx="24" fill="#131314"/><rect x="1" y="1" width="1278" height="298" rx="23" fill="none" stroke="#71887a"/>
<path d="M940 0v300M1020 0v300M1100 0v300M1180 0v300M920 70h360M920 150h360M920 230h360" stroke="#202923"/>
<rect x="964" y="84" width="132" height="38" rx="9" fill="#29342e"/><rect x="1046" y="165" width="156" height="38" rx="9" fill="#29342e"/>
<svg x="50" y="58" width="94" height="94" viewBox="0 0 256 256" fill="#a5d9bd">${paths}</svg>
<g font-family="Segoe UI,Arial,sans-serif"><text x="146" y="132" fill="#a5d9bd" font-size="64" font-weight="700">Spiketail</text>
<text x="72" y="188" fill="#e5ece7" font-size="25">Calm the daily buzz.</text><text x="72" y="224" fill="#b0c3b7" font-size="20">Your calendar and tasks, across your devices.</text>
<rect x="1090" y="28" width="150" height="32" rx="16" fill="#202923" stroke="#71887a"/><text x="1165" y="49" fill="#a5d9bd" font-size="14" text-anchor="middle">PRIVATE BETA</text></g></svg>`);

const css=await readFile(new URL('../src/account.css',import.meta.url),'utf8');
const palettes=[...css.matchAll(/:root\[data-theme="(\w+)"\]\s*\{([^}]+)\}/g)].map(([,name,body])=>({name,...Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/g)].map(m=>[m[1],m[2]]))}));
const tiles=palettes.filter(t=>ELEMENT_THEMES.includes(t.name)).map((t,i)=>{
  const x=20+(i%3)*420,y=20+Math.floor(i/3)*166;
  return `<g transform="translate(${x} ${y})"><rect width="400" height="146" rx="14" fill="${t.bg}" stroke="${t.border}"/>
  <circle cx="27" cy="29" r="6" fill="${t.accent}"/><text x="45" y="36" font-size="21" font-weight="600" fill="${t.text}">${t.name}</text>
  <rect x="20" y="57" width="360" height="68" rx="8" fill="${t.panel}"/>
  <rect x="32" y="69" width="5" height="44" rx="2" fill="${t.accent}"/><rect x="50" y="75" width="136" height="6" rx="3" fill="${t.text}"/><rect x="50" y="92" width="92" height="5" rx="2" fill="${t.muted}"/>
  <rect x="270" y="76" width="94" height="30" rx="7" fill="${t.accent}"/><path d="M313 86v10m-5-5h10" stroke="${t['on-accent']}" stroke-width="2"/></g>`;
}).join('');
await writeFile(new URL('themes.svg',output),`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="518" viewBox="0 0 1280 518" role="img" aria-labelledby="title desc"><title id="title">Nine Spiketail theme palettes</title><desc id="desc">Spiketail, Fire, Earth, Forest, Air, Metal, Ice, Water, and Thunder. Illustrative cards use the app's actual background, text, and accent colors.</desc><rect width="1280" height="518" rx="20" fill="#131314"/><g font-family="Segoe UI,Arial,sans-serif">${tiles}</g></svg>`);

const event=(id,title,date,start,end,color='Green',extra={})=>({id,type:'event',title,date,start,end,color,description:'',global:false,repeat:'none',...extra});
const task=(id,title,date,extra={})=>({id,type:'task',title,date,description:'',global:false,repeat:'none',done:{},completedAt:null,...extra});
let data={theme:'Spiketail',importDismissed:true,events:[
  event('sunday','Slow Sunday','2026-10-25','10:00','11:00','Lavender'),
  event('focus','Focus time','2026-10-26','09:00','10:30','Green',{recurrence:makeRecurrence('weekdays','2026-10-26')}),
  event('review','Design review','2026-10-26','11:00','12:00','Light blue'),
  event('walk','Walk & reset','2026-10-26','15:00','15:30','Lime green'),
  event('coffee','Coffee with Sam','2026-10-27','12:00','13:00','Brown'),
  event('creative','Make something','2026-10-28','14:00','15:30','Lavender'),
  event('class','Evening class','2026-10-29','17:30','18:30','Cyan'),
  event('wrap','Weekly wrap-up','2026-10-30','14:00','15:00','Yellow'),
  event('dinner','Dinner with friends','2026-10-30','18:00','19:30','Red'),
  event('market','Farmers market','2026-10-31','10:00','11:30','Brown')
],tasks:[
  task('t1','Outline the next idea','2026-10-26'),task('t2','Book a haircut','2026-10-26'),
  task('t3','Water the plants','2026-10-27'),task('t4','Send the draft','2026-10-28'),
  task('t5','Pick up groceries','2026-10-29'),task('t6','Plan next week','2026-10-30'),
  task('g1','Choose the next book','2026-10-26',{global:true}),
  task('g2','Plan a weekend trip','2026-10-26',{global:true}),
  task('g3','Organize the photo folder','2026-10-26',{global:true})
],history:[{id:'h1',title:'Clear the desk',date:'2026-10-26',at:Date.parse('2026-10-26T08:00:00-05:00')}]};
let revision=0;
const browser=await chromium.launch();
try {
  const context=await browser.newContext({viewport:{width:1600,height:900},deviceScaleFactor:1,timezoneId:'America/Chicago',locale:'en-US',colorScheme:'dark'});
  const page=await context.newPage();
  await page.clock.setFixedTime(new Date('2026-10-26T10:15:00-05:00'));
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const json=value=>route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'demo'});
    if(path==='/api/state' && req.method()==='PUT'){data=req.postDataJSON().data;return json({revision:++revision});}
    if(path==='/api/state')return json({data,revision});
    if(path==='/api/auth/config')return json({privateBeta:true});
    return json({ok:true});
  });
  await page.goto('http://127.0.0.1:5174/');
  await page.getByRole('button',{name:'Alex ▾'}).waitFor();
  await page.getByRole('button',{name:/Coffee with Sam/}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  // Crop only unused page space; leave the app's actual layout and styling intact.
  const capture=async name=>{
    const height=await page.locator('footer').evaluate(el=>Math.ceil(el.getBoundingClientRect().bottom+24));
    await page.screenshot({path:fileURLToPath(new URL(name,output)),clip:{x:0,y:0,width:1600,height:Math.min(height,page.viewportSize().height)}});
  };
  await capture('week-view.png');
  await page.setViewportSize({width:1600,height:1200});
  await page.getByRole('button',{name:'Day',exact:true}).click();
  await page.locator('.day-card').waitFor({state:'detached'});
  // Day button retains the selected Sunday; select the sample Monday explicitly.
  await page.getByRole('button',{name:'Choose date',exact:true}).click();
  await page.getByLabel('Enter date (YYYY-MM-DD)',{exact:true}).fill('2026-10-26');
  await page.getByRole('button',{name:'Go',exact:true}).click();
  await capture('day-view.png');
  await page.setViewportSize({width:1600,height:1600});
  await page.getByRole('button',{name:'Create event',exact:true}).click();
  await page.getByLabel('Title',{exact:true}).fill('A little time to focus');
  await page.getByLabel('Event repeat').selectOption('custom');
  await page.getByRole('button',{name:'Repeat on Wednesday',exact:true}).click();
  await page.getByRole('button',{name:'Repeat on Friday',exact:true}).click();
  await page.getByRole('radio',{name:'After a number of occurrences'}).check();
  await page.getByLabel('Occurrence count').fill('12');
  await page.getByRole('dialog',{name:'Add event',exact:true}).screenshot({path:fileURLToPath(new URL('repeating-events.png',output))});
  console.log('README artwork generated with fictional, local-only data.');
} finally {await browser.close();}
