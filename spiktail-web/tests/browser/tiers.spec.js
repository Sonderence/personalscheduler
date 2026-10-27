import { test, expect } from '@playwright/test';
import { ELEMENT_THEMES, FANTASY_THEMES, visibleTheme } from '../../shared/tiers.js';

async function fixture(page,{owner=true,tier='pro',theme='Spiketail'}={}){
  let loggedIn=true,preview=tier==='pro'?null:tier,revision=0;
  let data={events:[{id:'sample',type:'event',title:'Focus time',date:'2026-10-27',start:'09:00',end:'10:00',color:'Green',description:'',global:false,repeat:'none'}],tasks:[{id:'sample-task',title:'Plan the next idea',date:'2026-10-27',global:true,repeat:'none',description:'',done:{},completedAt:null}],history:[],theme,importDismissed:true};
  const access=()=>owner?{role:'admin',tier:'pro',effectiveTier:preview||'pro',previewTier:preview}:{role:'member',tier:'free',effectiveTier:'free',previewTier:null};
  const writes=[];
  await page.clock.setFixedTime(new Date('2026-10-27T10:15:00-05:00'));
  await page.route('**/api/**',async route=>{
    const r=route.request(),path=new URL(r.url()).pathname;
    const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/auth/config')return json({privateBeta:true});
    if(path==='/api/auth/login'){loggedIn=true;preview=null;return json({ok:true});}
    if(!loggedIn)return json({error:'Please log in.'},401);
    if(path==='/api/account')return json({name:owner?'Alex':'Jamie',username:owner?'owner':'tester',...access()});
    if(path==='/api/admin' || path==='/api/admin/preview'){
      if(!owner)return json({error:'Administrator access required.'},403);
      if(r.method()==='POST')preview=r.postDataJSON().tier;
      return json(access());
    }
    if(path==='/api/logout'){loggedIn=false;return json({ok:true});}
    if(path==='/api/state'){
      if(r.method()==='PUT'){writes.push(r.postDataJSON());data=r.postDataJSON().data;revision++;return json({revision});}
      return json({data,revision});
    }
    return json({ok:true});
  });
  return {writes,access,get data(){return data;},setPreview:value=>{preview=value;}};
}

test('owner can preview every tier, retains admin controls, and fresh login returns to Pro',async({page},testInfo)=>{
  const api=await fixture(page);await page.goto('/admin');await expect(page.getByRole('heading',{name:'Admin controls',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Return to Pro'})).toBeEnabled();
  await page.setViewportSize({width:1440,height:1100});await page.screenshot({path:testInfo.outputPath('admin-pro.png'),fullPage:true});
  await page.getByRole('button',{name:/^Free /}).click();await expect(page.getByRole('button',{name:/^Free /})).toHaveAttribute('aria-pressed','true');expect(api.access().tier).toBe('pro');
  await page.getByRole('link',{name:'View calendar'}).click();await page.getByRole('button',{name:'Alex ▾'}).click();
  await expect(page.getByRole('link',{name:'Admin controls',exact:false}).last()).toBeVisible();await page.getByRole('button',{name:/Choose theme/}).click();await expect(page.getByRole('radio')).toHaveCount(9);await expect(page.getByRole('heading',{name:'Fantasy Premium'})).toHaveCount(0);await page.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'Alex ▾'}).click();
  await page.getByRole('link',{name:'Admin controls',exact:false}).last().click();await page.getByRole('button',{name:'Return to Pro'}).click();
  await expect(page.getByRole('button',{name:/^Pro /})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:/^Free /}).click();await page.getByRole('button',{name:'Log out',exact:true}).click();
  await page.getByLabel('Username or email').fill('owner');await page.getByLabel('Password',{exact:true}).fill('correct1!');await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.getByRole('button',{name:/^Pro /})).toHaveAttribute('aria-pressed','true');expect(api.access().previewTier).toBe(null);
});

test('Premium and Pro show the visual theme gallery, save all Fantasy themes, and support keyboard access',async({page},testInfo)=>{
  const api=await fixture(page,{tier:'premium'});await page.setViewportSize({width:1560,height:1100});await page.goto('/');
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  const dialog=page.getByRole('dialog',{name:'Choose your atmosphere.'});await expect(dialog.getByRole('radio')).toHaveCount(18);
  await expect(dialog.getByRole('heading',{name:'Elements Free'})).toBeVisible();
  await dialog.screenshot({path:testInfo.outputPath('theme-elements.png')});
  for(const name of FANTASY_THEMES){
    await dialog.getByRole('radio',{name,exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme',name);await expect(dialog.getByRole('radio',{name,exact:true})).toBeChecked();
  }
  await dialog.getByRole('radio',{name:'Dragon',exact:true}).click();await expect.poll(()=>api.writes.at(-1)?.data.theme).toBe('Dragon');
  await dialog.locator('.theme-collection').nth(1).screenshot({path:testInfo.outputPath('theme-fantasy.png')});
  await dialog.getByRole('radio',{name:'Dragon',exact:true}).focus();await page.keyboard.press('ArrowRight');await expect(dialog.getByRole('radio',{name:'Phoenix',exact:true})).toBeChecked();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.getByRole('button',{name:'Alex ▾'})).toBeFocused();
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();await dialog.getByRole('radio',{name:'Dragon',exact:true}).click();await dialog.getByRole('button',{name:'Done',exact:true}).click();
  await expect.poll(()=>api.writes.at(-1)?.data.theme).toBe('Dragon');await expect(page.getByRole('status').first()).toHaveText('Synced');
  await page.locator('.app').screenshot({path:testInfo.outputPath('calendar-dragon.png')});
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();await page.setViewportSize({width:390,height:844});
  await dialog.getByRole('radio',{name:'Fairy',exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await dialog.screenshot({path:testInfo.outputPath('theme-mobile.png')});
  await dialog.getByRole('button',{name:'Done',exact:true}).click();await expect.poll(()=>api.writes.at(-1)?.data.theme).toBe('Fairy');
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','Fairy');
  expect(ELEMENT_THEMES).toHaveLength(9);
});

test('a Free preview preserves its saved Fantasy preference and an owner cannot delete their account',async({page})=>{
  const api=await fixture(page,{tier:'free',theme:'Dragon'});await page.goto('/');await expect(page.locator('html')).toHaveAttribute('data-theme','Spiketail');expect(api.data.theme).toBe('Dragon');
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:'Account settings',exact:true}).click();await expect(page.getByText('Owner account protected from deletion.')).toBeVisible();await expect(page.getByRole('button',{name:'Delete account',exact:true})).toHaveCount(0);
  api.setPreview(null);await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','Dragon');expect(visibleTheme(api.data.theme,api.access().effectiveTier)).toBe('Dragon');
});

test('ordinary beta users stay Free and cannot open admin controls or Fantasy themes',async({page},testInfo)=>{
  await fixture(page,{owner:false});await page.goto('/');await page.getByRole('button',{name:'Jamie ▾'}).click();
  await expect(page.getByRole('link',{name:/Admin controls/})).toHaveCount(0);await page.getByRole('button',{name:/Choose theme/}).click();await expect(page.getByRole('radio')).toHaveCount(9);await expect(page.getByRole('heading',{name:'Fantasy Premium'})).toHaveCount(0);
  await page.getByRole('dialog',{name:'Choose your atmosphere.'}).screenshot({path:testInfo.outputPath('free-theme-picker.png')});
  await page.goto('/admin');await expect(page.getByRole('heading',{name:'Admin access required'})).toBeVisible();await expect(page.getByRole('button',{name:'Return to Pro'})).toHaveCount(0);
});
