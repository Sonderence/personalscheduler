import { test, expect } from '@playwright/test';
import { renderReminderEmail } from '../../server/reminder-email-template.js';
import { fileURLToPath } from 'node:url';

test('reminder email preview is readable on desktop and mobile with the app brand and day link',async({page},info)=>{
  await page.route('https://spiketailtasks.com/pwa-192.png',route=>route.fulfill({path:fileURLToPath(new URL('../../public/pwa-192.png',import.meta.url))}));
  const content=renderReminderEmail({title:'A little space to plan',date:'2026-11-04',start:'09:30',end:'10:30',timeZone:'America/Chicago',minutes:10},'https://spiketailtasks.com');
  await page.setContent(content.html);await expect(page.getByRole('heading',{name:'A little space to plan'})).toBeVisible();await expect(page.getByRole('link',{name:'Open Spiketail',exact:true})).toHaveAttribute('href','https://spiketailtasks.com/?reminderDate=2026-11-04');
  for(const [name,width] of [['desktop',840],['mobile',375]]){await page.setViewportSize({width,height:820});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath(`reminder-email-${name}.png`),fullPage:true});}
  await page.setContent(renderReminderEmail({title:'A'.repeat(200),date:'2026-11-04',start:'09:30',timeZone:'America/Chicago'},'https://spiketailtasks.com').html);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
