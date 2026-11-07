import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const project='plhegoyhfccgqrampfzy';
export async function hostedBackup({root,recipient,authenticated,run=execute,now=new Date()}){
  if(!authenticated)throw new Error('Backup authentication is not configured.');
  if(!/^age1[023456789acdefghjklmnpqrstuvwxyz]{58}$/.test(recipient||''))throw new Error('Configure a native age public recipient key.');
  root=resolve(root);
  await mkdir(root,{recursive:true,mode:0o700});
  const privateDir=await mkdtemp(join(root,'.private-'));
  const output=join(root,'encrypted');
  let stage='initialization';
  const call=async(command,args)=>run(command,args,{cwd:privateDir});
  const query=async sql=>{
    const raw=await call('npx',['--yes','supabase@3.0.0','db','query',`--remote=${project}`,'--read-only','--output-format','json',sql,'--agent','yes']);
    const text=String(raw),start=text.indexOf('{');
    if(start<0)throw new Error('Query format');
    const result=JSON.parse(text.slice(start));
    if(!Array.isArray(result.rows))throw new Error('Query rows');
    return result.rows;
  };
  const json=async(name,value)=>writeFile(join(privateDir,name),JSON.stringify(value,null,2)+'\n',{mode:0o600});
  try{
    await mkdir(output,{recursive:true,mode:0o700});
    stage='ledger export';
    await json('deletions.json',{project,exportedAt:now.toISOString(),rows:await query('select user_id, deleted_at from public.account_deletion_ledger order by deleted_at, user_id')});
    stage='ledger encryption';
    await call('age',['--encrypt','--recipient',recipient,'--output',join(output,'deletions.json.age'),join(privateDir,'deletions.json')]);

    stage='database exports';
    for(const [name,flags] of [
      ['roles.sql',['--role-only']],['schema.sql',[]],
      ['data.sql',['--data-only','--use-copy','--exclude','storage.buckets_vectors','--exclude','storage.vector_indexes']]
    ]){
      await call('npx',['--yes','supabase@3.0.0','db','dump',`--remote=${project}`,'--yes','--agent','yes',...flags,'--file',join(privateDir,name)]);
      if((await stat(join(privateDir,name))).size===0)throw new Error('Empty export');
    }
    stage='trigger export';
    const triggers=await query("select pg_get_triggerdef(t.oid) || ';' as definition from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace join pg_proc p on p.oid=t.tgfoid join pg_namespace f on f.oid=p.pronamespace where not t.tgisinternal and n.nspname in ('auth','storage') and f.nspname='public' order by n.nspname,c.relname,t.tgname");
    await writeFile(join(privateDir,'managed-schema-triggers.sql'),triggers.map(row=>row.definition).join('\n'),{mode:0o600});
    await json('manifest.json',{project,exportedAt:now.toISOString(),format:1,cli:'3.0.0',notes:'Logical exports are separate operations, not an atomic snapshot. Review managed-schema triggers on restore. Storage objects, Vault root keys and external configuration are not included.'});
    const files=['roles.sql','schema.sql','data.sql','managed-schema-triggers.sql','deletions.json','manifest.json'];
    const checksums={};
    for(const name of files)checksums[name]=createHash('sha256').update(await readFile(join(privateDir,name))).digest('hex');
    await json('checksums.json',checksums);
    stage='archive';
    await call('tar',['-czf',join(privateDir,'database.tar.gz'),'-C',privateDir,...files,'checksums.json']);
    stage='archive encryption';
    await call('age',['--encrypt','--recipient',recipient,'--output',join(output,'database.tar.gz.age'),join(privateDir,'database.tar.gz')]);
    return {output,ledger:true,snapshot:true};
  }catch{
    // Child-process errors can contain credentials, query results or database rows.
    await rm(join(output,'database.tar.gz.age'),{force:true});
    if(stage==='ledger encryption')await rm(join(output,'deletions.json.age'),{force:true});
    throw new Error(`Backup failed during ${stage}. Private provider output was suppressed.`);
  }finally{
    await rm(privateDir,{recursive:true,force:true});
  }
}

function execute(command,args,{cwd}){
  const result=spawnSync(command,args,{cwd,encoding:'utf8',timeout:8*60*1000,maxBuffer:16*1024*1024,env:{...process.env,CI:'true'}});
  if(result.error||result.status!==0)throw new Error('Child operation failed');
  return result.stdout;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    await hostedBackup({root:process.env.SPIKETAIL_BACKUP_ROOT,recipient:process.env.SPIKETAIL_BACKUP_RECIPIENT,authenticated:Boolean(process.env.SUPABASE_ACCESS_TOKEN)});
    console.log('Encrypted database snapshot and separate deletion ledger prepared.');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
