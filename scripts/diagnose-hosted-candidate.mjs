// Restricted candidate diagnostic. Never produces certified release evidence.
// Only already authorized synthetic managed accounts are permitted.
import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const origin='https://kxnwyeqyutuedowmrjll.supabase.co';
const api=origin+'/functions/v1/owbd-api-candidate';
const key=process.env.VITE_SUPABASE_ANON_KEY;
const url=process.env.VITE_SUPABASE_URL;
const checks={};
const set=(id,status,reason)=>{checks[id]={status,reason};console.log(id+': '+status+' — '+reason);};
const report=()=>writeFileSync(process.env.OWBD_DIAGNOSTIC_REPORT||'candidate-diagnostic.json',JSON.stringify({environment:'restricted-candidate',certifiedProduction:false,commit:process.env.GITHUB_SHA,checkedAt:new Date().toISOString(),checks},null,2));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const assert=(ok,code)=>{if(!ok)throw Error(code);};
async function call(path,{token,context,body,method='GET',provider=false}={}){
 const headers={accept:'application/json'};
 if(key)headers.apikey=key;
 if(token)headers.Authorization='Bearer '+token;
 if(context)headers['x-owbd-context']=context;
 if(body!==undefined)headers['Content-Type']='application/json';
 return fetch((provider?origin:api)+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
}
async function data(path,opts){
 const r=await call(path,opts);
 assert(r.status===200,'HTTP_'+r.status);
 const j=await r.json();assert(j?.data&&typeof j.data==='object','INVALID_ENVELOPE');return j.data;
}
async function run(id,fn){
 try{await fn();set(id,'PASS','Actual restricted hosted assertion');return true;}
 catch(e){const reason=String(e?.message||'REQUEST_FAILED');set(id,'FAIL',/^(HTTP_[0-9]{3}|[A-Z0-9_]{3,80})$/.test(reason)?reason:'REQUEST_FAILED');return false;}
}
async function signIn(kind){
 const email=process.env['OWBD_HOSTED_'+kind+'_EMAIL'],password=process.env['OWBD_HOSTED_'+kind+'_PASSWORD'];
 if(!email||!password){set(kind+'_AUTH','NOT_RUN','Approved CI credentials unavailable');return null;}
 let session=null;
 await run(kind+'_AUTH',async()=>{
  const r=await call('/auth/v1/token?grant_type=password',{provider:true,method:'POST',body:{email,password}});
  assert(r.status===200,'HTTP_'+r.status);
  const j=await r.json();
  assert(uuid.test(j?.user?.id||'')&&typeof j.access_token==='string'&&typeof j.refresh_token==='string','INVALID_SESSION');
  // No real-account mutation. Membership in the server-owned acceptance allowlist is mandatory.
  assert(j.user.app_metadata?.owbd_acceptance===true,'NOT_AUTHORIZED_SYNTHETIC_ACCOUNT');
  session={token:j.access_token,refresh:j.refresh_token,subject:j.user.id};
 });
 return session;
}
try{
 await run('PUBLIC_HELP',async()=>{const d=await data('/help?locale=EN');assert(Array.isArray(d.items)&&d.items.length>0,'HELP_CONTRACT');});
 await run('ANONYMOUS_SESSION_DENIAL',async()=>{const r=await call('/session/access');assert(r.status===401||r.status===403,'UNAUTHORIZED_ACCESS');});
 if(!key||url!==origin){
  set('MANAGED_ACCEPTANCE','NOT_RUN','Approved Supabase CI configuration missing or incorrect');
 } else {
  const ind=await signIn('INDIVIDUAL');
  if(ind){
   const opts={token:ind.token,context:'INDIVIDUAL'};
   await run('INDIVIDUAL_A78',async()=>{const d=await data('/session/access',opts);assert(d.subjectId===ind.subject&&d.effectiveContext==='INDIVIDUAL'&&d.activeRoles?.includes('CITIZEN')&&d.allowedWorkspaces?.includes('CITIZEN'),'INDIVIDUAL_SCOPE');});
   let grantPath=null;
   await run('INDIVIDUAL_A50_A71',async()=>{
    const d=await data('/me/cases?locale=EN&limit=20',opts);assert(Array.isArray(d.items),'CASE_LIST');
    for(const row of d.items){
     assert(uuid.test(row.caseId||''),'CASE_ID');
     const c=await data('/cases/'+row.caseId+'?locale=EN',opts);assert(c.caseId===row.caseId&&Array.isArray(c.documents),'CASE_BINDING');
     const f=c.documents.find(x=>uuid.test(x.fileId||'')&&/^[a-f0-9]{64}$/.test(x.sha256||'')&&Number.isSafeInteger(x.sizeBytes)&&x.sizeBytes>0&&x.sizeBytes<=10485760&&['application/pdf','image/jpeg','image/png'].includes(x.mimeType));
     if(!f)continue;
     const g=await data('/files/'+f.fileId+'/grant',{...opts,method:'POST',body:{purpose:'INTAKE',requestKey:randomUUID()}});
     const prefix=api+'/files/grants/';assert(g.fileId===f.fileId&&g.mimeType===f.mimeType&&typeof g.grantUrl==='string'&&g.grantUrl.startsWith(prefix)&&/^[a-f0-9]{64}$/.test(g.grantUrl.slice(prefix.length)),'GRANT_BINDING');
     const path=g.grantUrl.slice(api.length);const r=await call(path,opts);assert(r.status===200&&r.headers.get('content-type')?.split(';')[0]===f.mimeType,'GRANT_BYTES');
     const bytes=Buffer.from(await r.arrayBuffer());assert(bytes.length===f.sizeBytes&&createHash('sha256').update(bytes).digest('hex')===f.sha256,'FILE_CHECKSUM');
     grantPath=path;break;
    }
    assert(grantPath,'NO_AUTHORIZED_FILE_FIXTURE');
   });
   await run('INDIVIDUAL_A77',async()=>{const d=await data('/session/revoke-file-grants',{...opts,method:'POST',body:{}});assert(d.accepted===true,'REVOKE_NOT_ACCEPTED');assert(grantPath,'NO_VERIFIED_GRANT');const r=await call(grantPath,opts);assert([401,403,404].includes(r.status),'GRANT_NOT_REVOKED');const still=await data('/session/access',opts);assert(still.subjectId===ind.subject,'SESSION_SCOPE_LOST');});
   let token=ind.token,refresh=ind.refresh;
   await run('INDIVIDUAL_REFRESH_RESTORE',async()=>{
    const r=await call('/auth/v1/token?grant_type=refresh_token',{provider:true,method:'POST',body:{refresh_token:refresh}});assert(r.status===200,'HTTP_'+r.status);
    const j=await r.json();assert(typeof j.access_token==='string'&&typeof j.refresh_token==='string','REFRESH_TOKEN');token=j.access_token;refresh=j.refresh_token;
    const u=await call('/auth/v1/user',{provider:true,token});assert(u.status===200,'HTTP_'+u.status);const who=await u.json();assert(who.id===ind.subject,'SUBJECT_CHANGED');
    const d=await data('/session/access',{token,context:'INDIVIDUAL'});assert(d.subjectId===ind.subject&&d.effectiveContext==='INDIVIDUAL','RESTORED_SCOPE');
   });
   await run('INDIVIDUAL_LOGOUT',async()=>{
    const r=await call('/auth/v1/logout?scope=global',{provider:true,method:'POST',token});assert(r.status===200||r.status===204,'HTTP_'+r.status);
    const a=await call('/session/access',{token,context:'INDIVIDUAL'});assert([401,403].includes(a.status),'SESSION_NOT_REVOKED');
    const rt=await call('/auth/v1/token?grant_type=refresh_token',{provider:true,method:'POST',body:{refresh_token:refresh}});assert([400,401,403].includes(rt.status),'REFRESH_NOT_REVOKED');
   });
  }
  const company=await signIn('COMPANY');
  if(company){
   const opts={token:company.token,context:'COMPANY'};
   await run('COMPANY_A78_OW13_A02',async()=>{const s=await data('/session/access',opts);assert(s.subjectId===company.subject&&s.effectiveContext==='COMPANY'&&JSON.stringify(s.activeRoles)==='["COMPANY_REPRESENTATIVE"]'&&JSON.stringify(s.allowedWorkspaces)==='["COMPANY"]'&&s.officeIds?.length===0&&s.allowedActions?.includes('OW13-A02'),'COMPANY_SCOPE');const c=await data('/company?locale=EN',opts);assert(uuid.test(c.companyId||'')&&uuid.test(c.profileVersionId||'')&&Number.isSafeInteger(c.revision)&&c.revision>=1&&['DRAFT','ACTIVE'].includes(c.status),'COMPANY_PROFILE');});
   await run('COMPANY_LOGOUT',async()=>{const r=await call('/auth/v1/logout?scope=global',{provider:true,method:'POST',token:company.token});assert(r.status===200||r.status===204,'HTTP_'+r.status);const s=await call('/session/access',opts);assert([401,403].includes(s.status),'COMPANY_SESSION_NOT_REVOKED');});
  }
 }
} finally {report();}
if(Object.values(checks).some(x=>x.status==='FAIL'||x.status==='NOT_RUN'))process.exitCode=1;
