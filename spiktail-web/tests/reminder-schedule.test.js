import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('free schedule validates Vault configuration, creates one minute job, and keeps secrets out of stored SQL',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create table public.reminder_settings(user_id uuid);
    create schema vault;create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
    create schema cron;create table cron.jobs(name text primary key,schedule text,command text);
    create function cron.schedule(p_name text,p_schedule text,p_command text) returns bigint language plpgsql as $$ begin
      insert into cron.jobs values(p_name,p_schedule,p_command) on conflict(name) do update set schedule=excluded.schedule,command=excluded.command;return 1;
    end;$$;
    create schema net;create table net.test_requests(url text,headers jsonb,body jsonb,timeout_milliseconds int);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language plpgsql as $$ begin
      insert into net.test_requests values(url,headers,body,timeout_milliseconds);return 42;
    end;$$;`);
  // Extension installation is a Supabase platform operation, not emulated here.
  const sql=(await readFile(new URL('../supabase/setup/schedule-reminders.sql',import.meta.url),'utf8')).replace(/^create extension.*;\r?\n/gm,'');
  await assert.rejects(()=>db.exec(sql),/project_url/);
  await db.exec("insert into vault.decrypted_secrets values('spiketail_project_url','https://example.supabase.co')");
  await assert.rejects(()=>db.exec(sql),/REMINDER_CRON_SECRET/);
  const secret='private-test-cron-token-'.repeat(3);
  await db.query("insert into vault.decrypted_secrets values('spiketail_reminder_cron_secret',$1)",[secret]);
  await db.exec(sql);await db.exec(sql);
  const jobs=(await db.query('select * from cron.jobs')).rows;assert.equal(jobs.length,1);assert.equal(jobs[0].schedule,'* * * * *');assert.equal(jobs[0].command.includes(secret),false);
  await db.exec(jobs[0].command);
  const request=(await db.query('select * from net.test_requests')).rows[0];
  assert.equal(request.url,'https://example.supabase.co/functions/v1/spiketail-reminders');assert.equal(request.headers.Authorization,'Bearer '+secret);assert.equal(request.timeout_milliseconds,55000);
  await db.exec("update vault.decrypted_secrets set decrypted_secret='https://evil.test' where name='spiketail_project_url'");
  await assert.rejects(()=>db.exec(sql),/project_url/);
});
