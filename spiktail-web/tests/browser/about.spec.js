import { test, expect } from '@playwright/test';

test('public overview loads without authentication, renders its assets, and works on desktop and mobile',async({page},testInfo)=>{
  const apiCalls=[];
  await page.route('**/api/**',route=>{apiCalls.push(route.request().url());return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Please log in."}'});});
  await page.goto('/about');
  await expect(page).toHaveTitle('Spiketail — Product overview');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Calm thedaily buzz.');
  await expect(page.getByText('This overview is open to everyone.',{exact:false})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Request access or sign in.'})).toBeVisible();
  await expect(page.locator('.about-page')).not.toContainText('private beta');await expect(page.locator('.about-beta-panel')).toContainText('To request private login access, contact the project owner via email using the contact details on the résumé');await expect(page.locator('.about-facts')).toContainText('9Free themes');await expect(page.locator('#case-study')).toContainText('Informal conversations');await expect(page.locator('#case-study a')).toHaveCount(3);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const summary=page.locator('.about-detail summary');await summary.click();
    const images=page.locator('.about-page img');
    for(const img of await images.all()){await img.scrollIntoViewIfNeeded();await expect.poll(()=>img.evaluate(el=>el.complete && el.naturalWidth>0)).toBe(true);}
    await summary.click();await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:testInfo.outputPath(`about-${width}.png`),fullPage:true});if(width===1440)await page.locator('#case-study').screenshot({path:testInfo.outputPath('ux-case-study.png')});
  }
  expect(apiCalls).toEqual([]);
  await page.reload();await expect(page.getByRole('heading',{level:1})).toBeVisible();
  expect(apiCalls).toEqual([]);
  await page.getByRole('link',{name:'Privacy Policy'}).click();await expect(page.getByRole('heading',{name:'Privacy Policy',exact:true})).toBeVisible();
});

test('overview is reachable from login, supports keyboard navigation, and returns to gated login',async({page})=>{
  await page.route('**/api/**',route=>{
    const config=new URL(route.request().url()).pathname==='/api/auth/config';
    return route.fulfill({status:config?200:401,contentType:'application/json',body:JSON.stringify(config?{privateBeta:true}:{error:'Please log in.'})});
  });
  await page.goto('/');await page.getByRole('link',{name:'Explore Spiketail · Product overview'}).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
  await page.keyboard.press('Enter');await expect(page.locator('#about-main')).toBeFocused();
  await page.getByRole('link',{name:'Read the case study',exact:true}).click();await expect(page).toHaveURL(/#case-study$/);await expect(page.getByRole('heading',{name:'Making the day easier to scan.'})).toBeInViewport();
  await page.getByRole('link',{name:'Features',exact:true}).click();await expect(page).toHaveURL(/#features$/);
  await page.getByRole('link',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Log in',exact:true})).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Only approved email addresses');
  await page.goto('/about/');await expect(page.getByRole('heading',{level:1})).toBeVisible();
});
