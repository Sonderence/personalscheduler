import { test, expect } from '@playwright/test';
import { THEMES } from '../../shared/validation.js';
import { THEME_EVENT_COLOR } from '../../shared/calendar.js';

test('private beta explains access restrictions and denied signup stays on the form',async({page},testInfo)=>{
  await backend(page,{loggedIn:false});
  await page.route('**/api/auth/config',route=>route.fulfill({contentType:'application/json',body:'{"privateBeta":true}'}));
  await page.route('**/api/auth/signup',route=>route.fulfill({status:403,contentType:'application/json',body:'{"error":"Spiketail is in private beta. Only approved email addresses can access the app."}'}));
  await page.goto('/');await expect(page.getByRole('note')).toContainText('Only approved email addresses');
  await page.getByRole('button',{name:'Sign up',exact:true}).click();
  for(const [label,value] of [['Name','Ada'],['Username','ada'],['Email','ada@example.com'],['Confirm email','ada@example.com'],['Password','correct1!'],['Confirm password','correct1!']])await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByRole('checkbox',{name:/I have read the Privacy Policy/}).check();
  await page.getByRole('button',{name:'Continue',exact:true}).click();await expect(page.getByRole('alert')).toContainText('private beta');await expect(page.getByRole('heading',{name:'Create account',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:testInfo.outputPath('private-beta-mobile.png'),fullPage:true});
});

test('revoked approval ends access on the next calendar refresh and public mode hides the notice',async({page})=>{
  await backend(page);await page.goto('/');await expect(page.getByRole('button',{name:'Ada ▾'})).toBeVisible();
  await page.route('**/api/state',route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"Session expired. Please log in."}'}));
  await page.route('**/api/auth/config',route=>route.fulfill({contentType:'application/json',body:'{"privateBeta":true}'}));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();await expect(page.getByRole('note')).toBeVisible();
  await page.route('**/api/auth/config',route=>route.fulfill({contentType:'application/json',body:'{"privateBeta":false}'}));
  await page.route('**/api/account',route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"Please log in."}'}));
  await page.reload();await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();await expect(page.getByRole('note')).toHaveCount(0);
});

test('policy pages are public, linked from account and calendar screens, and readable on mobile',async({page},testInfo)=>{
  let requests=0;await page.route('**/api/**',route=>{requests++;return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Please log in."}'});});
  for(const [path,title] of [['/privacy','Privacy Policy'],['/terms','Terms of Use']]){
    await page.goto(path);await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();expect(requests).toBe(0);
    await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(`${title}.png`),fullPage:true});
  }
  await page.getByRole('link',{name:'Back to Spiketail'}).click();await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();
  await expect(page.getByRole('navigation',{name:'Legal'}).getByRole('link',{name:'Privacy Policy'})).toHaveAttribute('href','/privacy');
  await page.getByRole('button',{name:'Sign up',exact:true}).click();await expect(page.locator('.signup-legal')).toContainText('I have read the Privacy Policy');
  await expect(page.locator('.signup-legal').getByRole('link',{name:'Terms of Use'})).toHaveAttribute('target','_blank');
  await page.unroute('**/api/**');await backend(page);await page.goto('/');await expect(page.locator('footer').getByRole('link',{name:'Terms of Use'})).toBeVisible();
});

test('account settings groups name/password changes and deletion requires exact confirmation',async({page},testInfo)=>{
  const api=await backend(page,{legacy:true});await page.goto('/');await page.getByRole('button',{name:'Ada ▾'}).click();
  await expect(page.getByRole('button',{name:'Change name',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Change password',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Account settings',exact:true}).click();
  await expect(page.getByRole('button',{name:'Change name',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Change password',exact:true})).toBeVisible();await expect(page.getByLabel('Theme',{exact:true})).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.getByRole('button',{name:'Ada ▾'}).click();await expect(page.getByRole('button',{name:/Choose theme/})).toBeVisible();
  await page.getByRole('button',{name:'Account settings',exact:true}).click();await page.getByRole('button',{name:'Delete account',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'Delete account?'});await expect(dialog).toContainText('cannot be undone');
  await expect(dialog.getByRole('button',{name:'Yes',exact:true})).toBeDisabled();await dialog.getByLabel('Type delete to confirm').fill('DELETE');await expect(dialog.getByRole('button',{name:'Yes',exact:true})).toBeDisabled();
  await dialog.getByRole('button',{name:'No, keep account'}).click();expect(api.writes.filter(w=>w.deletion)).toHaveLength(0);
  await page.getByRole('button',{name:'Delete account',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Delete account?'});await dialog.getByLabel('Type delete to confirm').fill('delete');
  await expect(dialog.getByRole('button',{name:'Yes',exact:true})).toBeDisabled();
  await page.setViewportSize({width:390,height:844});await dialog.screenshot({path:testInfo.outputPath('delete-account-mobile.png')});
  await dialog.getByLabel('Current password',{exact:true}).fill('correct1!');
  await dialog.getByRole('button',{name:'Yes',exact:true}).click();await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();expect(api.writes.filter(w=>w.deletion)).toEqual([{deletion:{confirmation:'delete',currentPassword:'correct1!'}}]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('spiketail')).tasks[0].id)).toBe('legacy-task');
});

test('a failed deletion keeps the account and modal available to retry',async({page})=>{
  await backend(page);await page.route('**/api/account',route=>route.request().method()==='DELETE' ? route.fulfill({status:503,contentType:'application/json',body:'{"error":"Service unavailable. Please try again."}'}):route.fallback());
  await page.goto('/');await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByRole('button',{name:'Account settings',exact:true}).click();await page.getByRole('button',{name:'Delete account',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Delete account?'});await dialog.getByLabel('Type delete to confirm').fill('delete');await dialog.getByLabel('Current password',{exact:true}).fill('correct1!');await dialog.getByRole('button',{name:'Yes',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText('Service unavailable');await expect(dialog.getByLabel('Current password',{exact:true})).toHaveValue('');await expect(dialog.getByRole('button',{name:'Yes',exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.getByRole('button',{name:'Delete account',exact:true})).toBeFocused();
});
test('calendar tagline aligns with the wordmark and uses a tighter logo gap',async({page},testInfo)=>{
  await backend(page);await page.goto('/');
  await expect(page.locator('.calendar-brand')).toBeVisible();
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:844});
    const word=await page.locator('.calendar-brand .spiketail-wordmark').boundingBox();
    const tagline=await page.locator('.calendar-brand .subtitle').boundingBox();
    const mark=await page.locator('.calendar-brand svg').boundingBox();
    expect(Math.abs(word.x-tagline.x)).toBeLessThan(1);
    expect(word.x-(mark.x+mark.width)).toBeCloseTo(2,0);
    expect(mark.width).toBeCloseTo(36,0);
    expect(mark.y+mark.height/2-(word.y+word.height/2)).toBeCloseTo(1,0);
    expect(tagline.y-(mark.y+mark.height)).toBeCloseTo(1,0);
  }
  await page.locator('.calendar-brand').screenshot({path:testInfo.outputPath('brand-spacing.png')});
});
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
    if(path==='/api/account' && req.method()==='DELETE'){writes.push({deletion:body});account=false;return json({ok:true});}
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
test('end-of-day time saves as 23:59 and plus-button content is centered',async({page},testInfo)=>{
  const api=await backend(page);await page.goto('/');
  const buttons=page.locator('.add-button');await expect(buttons.first()).toBeVisible();
  for(const button of await buttons.all()){
    const alignment=await button.evaluate(el=>{
      const box=el.getBoundingClientRect(),icon=el.querySelector('svg').getBoundingClientRect(),label=el.querySelector('span').getBoundingClientRect();
      return {iconY:icon.y+icon.height/2,labelY:label.y+label.height/2,buttonY:box.y+box.height/2,left:icon.x-box.x,right:box.right-label.right};
    });
    expect(Math.abs(alignment.iconY-alignment.labelY)).toBeLessThan(1);expect(Math.abs(alignment.buttonY-alignment.iconY)).toBeLessThan(1);expect(Math.abs(alignment.left-alignment.right)).toBeLessThan(1);
  }
  await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Until end of day');await page.getByLabel('Starts',{exact:true}).selectOption('23:30');await page.getByRole('checkbox',{name:'Ends next day'}).check();
  await page.getByLabel('Ends',{exact:true}).selectOption('23:59');await expect(page.getByRole('checkbox',{name:'Ends next day'})).not.toBeChecked();await expect(page.getByLabel('Ends',{exact:true}).locator('option').last()).toHaveText('11:59 PM (end of day)');
  await page.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>api.writes.at(-1)?.data.events[0]?.end).toBe('23:59');expect(api.writes.at(-1).data.events[0].endNextDay).toBe(false);
  await expect(page.getByRole('button',{name:/Until end of day/})).toContainText('11:59 PM');await page.screenshot({path:testInfo.outputPath('centered-add-buttons.png'),fullPage:true});
});
test('all nine themes can be selected and saved; old Grass accounts show Spiketail',async({page},testInfo)=>{
  const api=await backend(page,{theme:'Grass'});await page.goto('/');
  await page.getByRole('button',{name:'Ada ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  await expect(page.getByRole('radio',{name:'Spiketail',exact:true})).toBeChecked();await expect(page.getByRole('radio')).toHaveCount(9);await page.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'Ada ▾'}).click();
  for(const theme of [...THEMES].reverse()){
    await selectTheme(page,theme);await expect.poll(()=>api.writes.at(-1)?.data.theme).toBe(theme);
    expect(await page.evaluate(()=>document.documentElement.dataset.theme)).toBe(theme);
    const colors=await page.locator('.brand svg').evaluate(svg=>{
      const sample=document.createElement('span');sample.style.color='var(--accent)';document.body.append(sample);
      const expected=getComputedStyle(sample).color;sample.remove();
      return {fill:getComputedStyle(svg).fill,expected,transform:getComputedStyle(svg).transform};
    });
    expect(colors.fill).toBe(colors.expected);expect(colors.transform).toBe('none');
    await page.getByRole('button',{name:'Create event',exact:true}).click();
    await expect(page.getByLabel('Color',{exact:true})).toHaveValue(THEME_EVENT_COLOR[theme]);
    await expect(page.getByLabel('Color',{exact:true}).locator('option')).toHaveCount(9);
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.screenshot({path:testInfo.outputPath(`${theme.toLowerCase()}.png`),fullPage:true});
    await page.getByRole('button',{name:'Ada ▾'}).click();
  }
});
test('approved Sway mark renders at small sizes and is decorative beside live brand text',async({page},testInfo)=>{
  await backend(page,{loggedIn:false});await page.goto('/');
  await expect(page.getByRole('heading',{name:'Spiketail',exact:true})).toHaveCount(1);
  const svg=page.locator('.brand svg');await expect(svg).toHaveAttribute('aria-hidden','true');
  const approved=await page.evaluate(async()=>{
    const doc=new DOMParser().parseFromString(await (await fetch('/brand/symbol.svg')).text(),'image/svg+xml');
    return [...doc.querySelectorAll('path')].map(p=>p.getAttribute('d'));
  });
  expect(await svg.locator('path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d')))).toEqual(approved);
  await page.evaluate(()=>{
    const sample=document.createElement('section');sample.id='logo-size-review';sample.style.cssText='display:flex;flex-wrap:wrap;gap:20px;padding:24px;';
    for(const dark of [true,false]){
      const panel=document.createElement('div');panel.style.cssText=`padding:24px;background:${dark?'#131314':'#E5ECE7'};color:${dark?'#A5D9BD':'#131314'};display:flex;align-items:center;gap:20px;flex-wrap:wrap;`;
      for(const size of [16,24,32,40,64]){
        const group=document.createElement('div');group.style.textAlign='center';
        const mark=document.querySelector('.brand svg').cloneNode(true);mark.style.cssText=`display:block;width:${size}px;height:${size}px;color:inherit;`;
        group.append(mark,document.createTextNode(`${size}px`));panel.append(group);
      }
      for(const size of [16,32]){const image=document.createElement('img');image.src='/favicon.svg';image.width=size;image.height=size;image.alt=`Favicon ${size}px`;panel.append(image);}
      sample.append(panel);
    }
    document.body.append(sample);
  });
  await page.locator('#logo-size-review img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  await page.locator('#logo-size-review').screenshot({path:testInfo.outputPath('small-logo-review.png')});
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
  await expect(page.getByText(/Strength: Good/)).toBeVisible();
  const acknowledgment=page.getByRole('checkbox',{name:/I have read the Privacy Policy/});
  await expect(acknowledgment).not.toBeChecked();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Create account',exact:true})).toBeVisible();
  await acknowledgment.check();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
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
  await page.getByRole('button',{name:'Ada ▾'}).click();await selectTheme(page,'Thunder');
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
  await page.getByRole('button',{name:'Create event',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).focus();await page.keyboard.press('Shift+Tab');await expect(page.getByRole('button',{name:'Save',exact:true})).toBeFocused();await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'Close',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.getByRole('button',{name:'Create event',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Ada ▾'}).click();await expect(page.getByRole('button',{name:/Choose theme/})).toBeInViewport();
});
test('create event syncs, conflicting edit waits for explicit resolution',async({page})=>{
  const api=await backend(page);await page.goto('/');await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Planning');await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>api.writes.length).toBe(1);expect(api.writes[0].data.events[0].title).toBe('Planning');
  api.setConflict(true);await page.getByRole('button',{name:'Ada ▾'}).click();await selectTheme(page,'Fire');
  await expect(page.getByRole('button',{name:'Use cloud version'})).toBeVisible();expect(api.writes.length).toBe(1);
  await page.getByRole('button',{name:'Use cloud version'}).click();await expect(page.getByRole('button',{name:'Use cloud version'})).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.dataset.theme)).toBe('Spiketail');
});
test('failed saves retain edits and can be retried without reload',async({page})=>{
  const api=await backend(page);await page.goto('/');await expect(page.getByRole('button',{name:'Ada ▾'})).toBeVisible();api.setFailSave(true);
  await page.getByRole('button',{name:'Ada ▾'}).click();await selectTheme(page,'Water');await expect(page.getByRole('status').first()).toContainText('Service unavailable. Please try again.');
  expect(api.writes.length).toBe(0);api.setFailSave(false);await page.getByRole('button',{name:'Retry save'}).click();await expect.poll(()=>api.writes.length).toBe(1);expect(api.writes[0].data.theme).toBe('Water');
});

test.describe('calendar refinements',()=>{
  test.use({timezoneId:'America/Chicago'});
  test('day view starts at 7am, menus dismiss outside, and Global Tasks collapses in its card',async({page},testInfo)=>{
    await backend(page,{legacy:true});await page.goto('/');
    await page.getByRole('button',{name:'Import browser data',exact:true}).click();
    await page.getByRole('button',{name:'Ada ▾'}).click();await expect(page.getByRole('region',{name:'Profile options'})).toBeVisible();
    await page.getByRole('heading',{name:/2026/}).click();await expect(page.getByRole('region',{name:'Profile options'})).toHaveCount(0);
    await page.locator('.global-disclosure summary').click();await expect(page.getByText('Imported task',{exact:true})).toBeHidden();
    await expect(page.locator('.global-disclosure summary')).toHaveAttribute('aria-label','Expand global tasks');
    await page.locator('.global-disclosure summary').click();await expect(page.getByText('Imported task',{exact:true})).toBeVisible();
    await expect(page.locator('header').getByText('Hide global tasks',{exact:true})).toHaveCount(0);
    // Linux CI lacks Segoe UI. Exercise fallback metrics at narrow week-column widths.
    for(const fallback of [false,true]){
      const style=fallback ? await page.addStyleTag({content:'.day-top {font-family:Arial,sans-serif;}'}):null;
      for(const width of [1280,1100]){
        await page.setViewportSize({width,height:900});
        for(const card of await page.locator('.week .day-card').all()){
          // Read all rectangles in one frame so a sync-status update cannot move
          // the page between separate measurements.
          const {button,date,bounds}=await card.evaluate(el=>({button:el.querySelector('.new-event').getBoundingClientRect().toJSON(),date:el.querySelector('.date-button').getBoundingClientRect().toJSON(),bounds:el.getBoundingClientRect().toJSON()}));
          expect(Math.abs(date.x-bounds.x-(bounds.x+bounds.width-button.x-button.width))).toBeLessThan(1);
          expect(Math.abs(date.y+date.height/2-button.y-button.height/2)).toBeLessThan(1);
          expect(button.x).toBeGreaterThanOrEqual(date.x+date.width);
        }
      }
      if(style)await style.evaluate(el=>el.remove());
    }
    await page.setViewportSize({width:1280,height:720});
    await page.getByRole('button',{name:'Day',exact:true}).click();
    await expect.poll(()=>page.locator('.timeline').evaluate(el=>el.scrollTop)).toBe(420);
    await page.getByRole('button',{name:'Week',exact:true}).click();await page.getByRole('button',{name:'Day',exact:true}).click();
    await expect.poll(()=>page.locator('.timeline').evaluate(el=>el.scrollTop)).toBe(420);
    await page.screenshot({path:testInfo.outputPath('day-view.png'),fullPage:true});
  });
  test('date picker highlights use the active theme and support keyboard selection',async({page},testInfo)=>{
    await backend(page,{theme:'Fire'});await page.goto('/');await page.getByRole('button',{name:'Choose date',exact:true}).click();
    const picker=page.getByRole('dialog',{name:'Choose calendar date'});await expect(picker).toBeVisible();
    const selected=picker.locator('[aria-pressed="true"]');
    const colors=await selected.evaluate(el=>({background:getComputedStyle(el).backgroundColor,accent:getComputedStyle(document.querySelector('.brand svg')).fill}));expect(colors.background).toBe(colors.accent);
    const current=await selected.getAttribute('data-date');
    const nextDate=new Date(current+'T12:00:00');nextDate.setDate(nextDate.getDate()+1);
    const next=[nextDate.getFullYear(),String(nextDate.getMonth()+1).padStart(2,'0'),String(nextDate.getDate()).padStart(2,'0')].join('-');
    await selected.focus();await page.keyboard.press('ArrowRight');
    await expect(picker.locator(`[data-date="${next}"]`)).toBeFocused();await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);await page.getByRole('button',{name:'Choose date',exact:true}).click();await expect(picker.locator('[aria-pressed="true"]')).toHaveAttribute('data-date',next);
    await page.screenshot({path:testInfo.outputPath('themed-date-picker.png'),fullPage:true});
    await page.keyboard.press('Escape');await expect(picker).toHaveCount(0);
    await page.getByRole('button',{name:'Choose date',exact:true}).click();
    await page.getByLabel('Enter date (YYYY-MM-DD)',{exact:true}).fill('2026-12-15');await page.getByRole('button',{name:'Go',exact:true}).click();
    await page.getByRole('button',{name:'Choose date',exact:true}).click();await expect(picker.locator('[aria-pressed="true"]')).toHaveAttribute('data-date','2026-12-15');
    await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Choose date',exact:true}).click();
    const box=await picker.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
    await page.keyboard.press('Escape');await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByRole('button',{name:'Event or task date',exact:true}).click();
    await expect(picker).toBeVisible();await page.keyboard.press('Escape');await expect(picker).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Add event',exact:true})).toBeVisible();
  });
  test('Don’t Import needs confirmation and stays dismissed after reloading without deleting local data',async({page})=>{
    const api=await backend(page,{legacy:true});await page.goto('/');await page.getByRole('button',{name:'Don’t Import',exact:true}).click();
    await expect(page.getByRole('alertdialog')).toContainText('Nothing will be imported or deleted');
    await page.getByRole('button',{name:'No, keep asking'}).click();await expect(page.getByRole('button',{name:'Don’t Import',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Don’t Import',exact:true}).click();await page.getByRole('button',{name:'Yes, don’t ask again'}).click();
    await expect.poll(()=>api.writes.at(-1)?.data.importDismissed).toBe(true);
    await page.reload();await expect(page.getByRole('button',{name:'Ada ▾'})).toBeVisible();await expect(page.getByRole('button',{name:'Don’t Import',exact:true})).toHaveCount(0);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('spiketail')).tasks[0].title)).toBe('Imported task');expect(api.writes.at(-1).data.tasks).toHaveLength(0);
  });
  test('event defaults obey the grace period and overnight events persist across both dates',async({page})=>{
    const api=await backend(page);await page.clock.setFixedTime(new Date('2026-10-25T15:01:00-05:00'));await page.goto('/');
    await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByLabel('Starts',{exact:true})).toHaveValue('15:00');await expect(page.getByLabel('Ends',{exact:true})).toHaveValue('16:00');await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.clock.setFixedTime(new Date('2026-10-25T15:04:00-05:00'));await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByLabel('Starts',{exact:true})).toHaveValue('15:30');await expect(page.getByLabel('Ends',{exact:true})).toHaveValue('16:30');await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.clock.setFixedTime(new Date('2026-10-25T23:04:00-05:00'));await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByLabel('Starts',{exact:true})).toHaveValue('23:30');await expect(page.getByLabel('Ends',{exact:true})).toHaveValue('00:30');await expect(page.getByRole('checkbox',{name:'Ends next day'})).toBeChecked();
    await page.getByLabel('Title',{exact:true}).fill('Overnight test');await page.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>api.writes.at(-1)?.data.events.length).toBe(1);expect(api.writes.at(-1).data.events[0].endNextDay).toBe(true);await expect(page.getByRole('button',{name:/Overnight test/})).toHaveCount(2);
  });
});

test.describe('repeating events',()=>{
  test.use({timezoneId:'America/Chicago'});
  async function start(page,title){
    await page.clock.setFixedTime(new Date('2026-10-26T15:01:00-05:00'));
    const api=await backend(page);await page.goto('/');await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill(title);
    await page.getByRole('button',{name:'Event or task date',exact:true}).click();await page.getByLabel('Enter date (YYYY-MM-DD)',{exact:true}).fill('2026-10-26');await page.getByRole('button',{name:'Go',exact:true}).click();
    return api;
  }
  test('daily count, one-occurrence edit, reload, and cancellation retain the rest of the series',async({page})=>{
    const api=await start(page,'Daily planning');await page.getByLabel('Event repeat').selectOption('daily');await page.getByLabel('Event repeat').selectOption('custom');await expect(page.getByLabel('Repeat unit')).toHaveValue('daily');
    await page.getByRole('radio',{name:'After a number of occurrences'}).check();await page.getByLabel('Occurrence count').fill('3');await page.getByRole('button',{name:'Save',exact:true}).click();
    await expect(page.getByRole('button',{name:/Daily planning/})).toHaveCount(3);await expect.poll(()=>api.writes.at(-1)?.data.events[0]?.recurrence.count).toBe(3);
    await page.locator('.event[data-occurrence-date="2026-10-27"]').click();await page.getByLabel('Title',{exact:true}).fill('Only Tuesday');
    await page.getByRole('button',{name:'Event or task date',exact:true}).click();await page.getByLabel('Enter date (YYYY-MM-DD)',{exact:true}).fill('2026-10-30');await page.getByRole('button',{name:'Go',exact:true}).click();
    await page.getByRole('button',{name:'Save',exact:true}).click();
    const scope=page.getByRole('dialog',{name:'Edit repeating event',exact:true});await expect(scope.getByRole('radio',{name:'This event',exact:true})).toBeChecked();await scope.getByRole('button',{name:'Save',exact:true}).click();
    await expect(page.getByRole('button',{name:/Only Tuesday/})).toHaveCount(1);await expect(page.getByRole('button',{name:/Daily planning/})).toHaveCount(2);
    await expect.poll(()=>api.writes.at(-1)?.data.events[0]?.exceptions?.['2026-10-27']?.title).toBe('Only Tuesday');await page.reload();await expect(page.getByRole('button',{name:/Only Tuesday/})).toHaveCount(1);
    expect(api.writes.at(-1).data.events[0].exceptions['2026-10-27'].date).toBe('2026-10-30');
    await page.getByRole('button',{name:/Only Tuesday/}).click();await page.getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('dialog',{name:'Delete repeating event'}).getByRole('button',{name:'Delete',exact:true}).click();
    await expect.poll(()=>api.writes.at(-1)?.data.events[0]?.exceptions?.['2026-10-27']).toBe(null);await expect(page.getByRole('button',{name:/Daily planning/})).toHaveCount(2);await expect(page.getByRole('button',{name:/Only Tuesday/})).toHaveCount(0);
    await page.locator('.event[data-occurrence-date="2026-10-28"]').click();await page.getByLabel('Title',{exact:true}).fill('Following planning');await page.getByRole('button',{name:'Save',exact:true}).click();await scope.getByRole('radio',{name:'This and following events'}).check();await scope.getByRole('button',{name:'Save',exact:true}).click();
    await expect.poll(()=>api.writes.at(-1)?.data.events.length).toBe(2);await expect(page.getByRole('button',{name:/Following planning/})).toHaveCount(1);await expect(page.getByRole('button',{name:/Daily planning/})).toHaveCount(1);
  });
  test('custom weekly days, all-events edit and all-events deletion work across weeks',async({page},testInfo)=>{
    const api=await start(page,'Weekly rhythm');await page.getByLabel('Event repeat').selectOption('custom');await page.getByRole('button',{name:'Repeat on Wednesday',exact:true}).click();await page.getByRole('button',{name:'Repeat on Friday',exact:true}).click();
    await page.getByRole('radio',{name:'After a number of occurrences'}).check();await page.getByLabel('Occurrence count').fill('5');await page.screenshot({path:testInfo.outputPath('custom-recurrence.png'),fullPage:true});await page.getByRole('button',{name:'Save',exact:true}).click();
    await expect(page.getByRole('button',{name:/Weekly rhythm/})).toHaveCount(3);await expect.poll(()=>api.writes.length).toBeGreaterThan(0);
    await page.getByRole('button',{name:'Next week',exact:true}).click();await expect(page.getByRole('button',{name:/Weekly rhythm/})).toHaveCount(2);await page.locator('.event[data-occurrence-date="2026-11-02"]').click();await page.getByLabel('Title',{exact:true}).fill('Updated rhythm');await page.getByRole('button',{name:'Save',exact:true}).click();
    const scope=page.getByRole('dialog',{name:'Edit repeating event'});await scope.getByRole('radio',{name:'All events',exact:true}).check();await scope.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('button',{name:'Past week',exact:true}).click();await expect(page.getByRole('button',{name:/Updated rhythm/})).toHaveCount(3);
    await page.locator('.event[data-occurrence-date="2026-10-26"]').click();await page.getByRole('button',{name:'Delete',exact:true}).click();const deletion=page.getByRole('dialog',{name:'Delete repeating event'});await deletion.getByRole('radio',{name:'All events',exact:true}).check();await deletion.getByRole('button',{name:'Delete',exact:true}).click();await expect.poll(()=>api.writes.at(-1)?.data.events.length).toBe(0);await expect(page.getByRole('button',{name:/Updated rhythm/})).toHaveCount(0);
  });
  test('custom monthly pattern and inclusive end date persist, and repeat changes require series scope',async({page})=>{
    const api=await start(page,'Monthly review');await page.getByLabel('Event repeat').selectOption('custom');await page.getByLabel('Repeat unit').selectOption('monthly');await page.getByLabel('Monthly repeat pattern').selectOption('-1');await page.getByRole('radio',{name:'On a date',exact:true}).check();
    await page.getByRole('button',{name:'Repeat end date',exact:true}).click();await page.getByLabel('Enter date (YYYY-MM-DD)',{exact:true}).fill('2027-02-28');await page.getByRole('button',{name:'Go',exact:true}).click();await page.getByRole('button',{name:'Save',exact:true}).click();
    await expect.poll(()=>api.writes.at(-1)?.data.events[0]?.recurrence.until).toBe('2027-02-28');expect(api.writes.at(-1).data.events[0].recurrence.ordinal).toBe(-1);
    await page.getByRole('button',{name:/Monthly review/}).click();await page.getByLabel('Repeat interval').fill('2');await page.getByRole('button',{name:'Save',exact:true}).click();const scope=page.getByRole('dialog',{name:'Edit repeating event'});await expect(scope.getByRole('radio',{name:'This event',exact:true})).toBeDisabled();await expect(scope).toContainText('clears individual changes');await scope.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByRole('dialog',{name:'Edit event',exact:true})).toBeVisible();
  });
});

async function selectTheme(page,name){await page.getByRole('button',{name:/Choose theme/}).click();await page.getByRole('radio',{name,exact:true}).click();await page.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'Ada ▾'}).click();}

test('Month view shifts by a week while retaining month navigation and the current day',async({page},testInfo)=>{
  await backend(page);await page.clock.setFixedTime(new Date('2026-10-27T12:00:00'));await page.goto('/');await page.getByRole('button',{name:'Month',exact:true}).click();
  const first=()=>page.locator('.month .new-event').first().getAttribute('aria-label');const initial=await first();
  await page.getByRole('button',{name:'Next week',exact:true}).click();const next=await first();expect(Date.parse(next.slice(-10))-Date.parse(initial.slice(-10))).toBe(7*86400000);
  await expect(page.locator('.month .date-button.active')).toHaveText('27');await expect(page.locator('.month .day-card')).toHaveCount(42);
  await page.screenshot({path:testInfo.outputPath('rolling-month.png'),fullPage:true});
  await page.getByRole('button',{name:'Previous week',exact:true}).click();expect(await first()).toBe(initial);
  await page.getByRole('button',{name:'Next period',exact:true}).click();await expect(page.locator('.toolbar h1')).toContainText('November');
  await page.getByRole('button',{name:'Today',exact:true}).click();expect(await first()).toBe(initial);await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
