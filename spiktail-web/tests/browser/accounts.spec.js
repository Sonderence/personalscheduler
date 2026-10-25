import { test, expect } from '@playwright/test';
import { THEMES } from '../../shared/validation.js';
test('an empty server response shows a useful connection error',async({page})=>{
  await page.route('**/api/**',route=>route.fulfill({status:500,body:''}));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Make sure it is running');
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
});
async function backend(page,{loggedIn=true,legacy=false,theme='Spiketail'}={}){
  let account=loggedIn,revision=0,conflict=false,failSave=false;
  let data={events:[],tasks:[],history:[],theme};
  if(legacy)await page.addInitScript(()=>localStorage.setItem('spiketail',JSON.stringify({events:[],tasks:[{id:'legacy-task',title:'Imported task',global:true,date:'2026-10-24',repeat:'none',description:'',completedAt:null}]})));
  const writes=[];
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;let body=req.postDataJSON();
    const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return account ? json({name:'Ada',username:'ada'}):json({error:'Please log in.'},401);
    if(path==='/api/auth/signup')return json({message:'Check your inbox for a code.'});
    if(path==='/api/auth/verify' || path==='/api/auth/login'){account=true;return json({ok:true});}
    if(path==='/api/logout'){account=false;return json({ok:true});}
    if(path==='/api/state' && req.method()==='PUT'){
      if(failSave)return json({error:'Service unavailable. Please try again.'},503);
      if(conflict)return json({error:'Another device changed this calendar.'},409);
      writes.push(body);data=body.data;revision++;return json({revision});
    }
    if(path==='/api/state')return json({data,revision});
    return json({ok:true});
  });
  return {writes,setConflict:value=>{conflict=value;},setFailSave:value=>{failSave=value;},remote:value=>{data=value;revision++;}};
}
test('all nine themes can be selected and saved; old Grass accounts show Spiketail',async({page},testInfo)=>{
  const api=await backend(page,{theme:'Grass'});await page.goto('/');
  await page.getByRole('button',{name:'Ada ▾'}).click();const select=page.getByLabel('Theme',{exact:true});
  await expect(select).toHaveValue('Spiketail');await expect(select.locator('option')).toHaveText(THEMES);
  for(const theme of [...THEMES].reverse()){
    await select.selectOption(theme);await expect.poll(()=>api.writes.at(-1)?.data.theme).toBe(theme);
    expect(await page.evaluate(()=>document.documentElement.dataset.theme)).toBe(theme);
    await page.getByRole('button',{name:'Ada ▾'}).click();
    await page.screenshot({path:testInfo.outputPath(`${theme.toLowerCase()}.png`),fullPage:true});
    await page.getByRole('button',{name:'Ada ▾'}).click();
  }
});
test('signup collects duplicate email/password, shows strength, and verifies an emailed code',async({page},testInfo)=>{
  await backend(page,{loggedIn:false});await page.goto('/');
  await expect(page.locator('.auth-input-group').first().getByRole('button',{name:'Forgot username'})).toBeVisible();
  await expect(page.locator('.auth-input-group').nth(1).getByRole('button',{name:'Forgot password'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Confirm email',exact:true})).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('login.png'),fullPage:true});
  await page.getByRole('button',{name:'Sign up',exact:true}).click();
  await expect(page.getByText('Calm the daily buzz. Your calendar and tasks, across your devices.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Forgot username'})).toHaveCount(0);await expect(page.getByRole('button',{name:'Forgot password'})).toHaveCount(0);
  await expect(page.locator('.auth-switch')).toContainText('Already have an account? Sign in');
  await page.screenshot({path:testInfo.outputPath('signup.png'),fullPage:true});
  await page.getByLabel('Name',{exact:true}).fill('Ada');await page.getByLabel('Username',{exact:true}).fill('ada');
  await page.getByLabel('Email',{exact:true}).fill('ada@example.com');await page.getByLabel('Confirm email',{exact:true}).fill('ada@example.com');
  await page.getByLabel('Password',{exact:true}).fill('very-secure123!');await page.getByLabel('Confirm password',{exact:true}).fill('very-secure123!');
  await expect(page.getByText(/Strength: Good/)).toBeVisible();await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Verify your email address to create your new account'})).toBeVisible();
  await expect(page.getByText('ada@example.com',{exact:false})).toBeVisible();
  await expect(page.locator('.code-digits input')).toHaveCount(6);
  await page.getByRole('button',{name:'Resend',exact:true}).click();
  await page.screenshot({path:testInfo.outputPath('confirmation.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.getByLabel('Confirmation code digit 1',{exact:true}).fill('12345678');
  await expect(page.locator('.code-digits input')).toHaveCount(8);
  await expect(page.getByRole('button',{name:'Cancel',exact:true})).toBeInViewport();
  await page.getByLabel('Confirmation code digit 1',{exact:true}).fill('123456');
  await expect(page.locator('.code-digits input')).toHaveCount(6);
  await expect(page.getByLabel('Confirmation code digit 6',{exact:true})).toHaveValue('6');
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ada ▾'})).toBeVisible();
});
test('login recovery links and signup sign-in link navigate to their intended forms',async({page})=>{
  await backend(page,{loggedIn:false});await page.goto('/');
  await page.getByRole('button',{name:'Forgot username'}).click();await expect(page.getByRole('heading',{name:'Recover username'})).toBeVisible();
  await page.getByRole('button',{name:'Back to sign in'}).click();await page.getByRole('button',{name:'Forgot password'}).click();await expect(page.getByRole('heading',{name:'Reset password'})).toBeVisible();
  await page.getByRole('button',{name:'Back to sign in'}).click();await page.getByRole('button',{name:'Sign up',exact:true}).click();await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();
});
test('explicit import, task completion, theme sync and logout preserve calendar controls',async({page},testInfo)=>{
  const api=await backend(page,{legacy:true});await page.goto('/');
  await expect(page.getByText('Imported task',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Import browser data',exact:true}).click();await expect(page.getByText('Imported task',{exact:true})).toBeVisible();
  await page.getByRole('checkbox',{name:'Complete Imported task'}).check();
  await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByLabel('Theme',{exact:true}).selectOption('Thunder');
  await expect.poll(()=>api.writes.length).toBeGreaterThan(0);expect(api.writes.at(-1).data.theme).toBe('Thunder');expect(api.writes.at(-1).data.history[0].title).toBe('Imported task');
  expect(await page.evaluate(()=>document.documentElement.dataset.theme)).toBe('Thunder');
  await page.screenshot({path:testInfo.outputPath('calendar-thunder.png'),fullPage:true});
  await page.getByRole('button',{name:'Completion history',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Imported task');await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.timeline')).toBeVisible();
  await page.getByRole('button',{name:'Month',exact:true}).click();await expect(page.locator('.month .day-card')).toHaveCount(42);
  await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByRole('button',{name:'Log out',exact:true}).click();await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();await expect(page.getByText('Imported task',{exact:true})).toHaveCount(0);
});
test('small-screen profile and keyboard event dialog remain usable',async({page})=>{
  await page.setViewportSize({width:390,height:844});await backend(page);await page.goto('/');
  await page.getByRole('button',{name:'＋ Create event',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).focus();await page.keyboard.press('Shift+Tab');await expect(page.getByRole('button',{name:'Save',exact:true})).toBeFocused();await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'Close',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.getByRole('button',{name:'＋ Create event',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Ada ▾'}).click();await expect(page.getByLabel('Theme',{exact:true})).toBeInViewport();
});
test('create event syncs, conflicting edit waits for explicit resolution',async({page})=>{
  const api=await backend(page);await page.goto('/');await page.getByRole('button',{name:'＋ Create event',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Planning');await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>api.writes.length).toBe(1);expect(api.writes[0].data.events[0].title).toBe('Planning');
  api.setConflict(true);await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByLabel('Theme',{exact:true}).selectOption('Fire');
  await expect(page.getByRole('button',{name:'Use cloud version'})).toBeVisible();expect(api.writes.length).toBe(1);
  await page.getByRole('button',{name:'Use cloud version'}).click();await expect(page.getByRole('button',{name:'Use cloud version'})).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.dataset.theme)).toBe('Spiketail');
});
test('failed saves retain edits and can be retried without reload',async({page})=>{
  const api=await backend(page);await page.goto('/');await expect(page.getByRole('button',{name:'Ada ▾'})).toBeVisible();api.setFailSave(true);
  await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByLabel('Theme',{exact:true}).selectOption('Water');await expect(page.getByRole('status').first()).toContainText('Service unavailable. Please try again.');
  expect(api.writes.length).toBe(0);api.setFailSave(false);await page.getByRole('button',{name:'Retry save'}).click();await expect.poll(()=>api.writes.length).toBe(1);expect(api.writes[0].data.theme).toBe('Water');
});
