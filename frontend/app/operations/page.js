'use client';
import { useState } from 'react';
import { useAuth } from '../../components/auth-provider';

const API=process.env.NEXT_PUBLIC_API_BASE_URL||'http://localhost:4000/api/v1';
const presets=[
 {label:'Unassigned public requests',method:'GET',path:'/operations/requests/unassigned',body:''},
 {label:'Request queue',method:'GET',path:'/operations/requests/queue',body:''},
 {label:'Request items (fetch item UUIDs)',method:'GET',path:'/operations/requests/REQUEST_UUID/items',body:''},
 {label:'Assign public request to this branch',method:'POST',path:'/operations/requests/REQUEST_UUID/assign',body:'{}'},
 {label:'Review request',method:'POST',path:'/operations/requests/REQUEST_UUID/review',body:JSON.stringify({decision:'APPROVE',notes:'Reviewed by authorized staff',policyVersion:'LOCAL-POLICY-1'},null,2)},
 {label:'Clinical allocation review (qualified reviewer)',method:'POST',path:'/operations/requests/REQUEST_UUID/items/ITEM_UUID/clinical-review',body:JSON.stringify({decision:'APPROVE',notes:'Reviewed under approved clinical allocation policy',policyVersion:'APPROVED-POLICY-VERSION'},null,2)},
 {label:'Reserve released component',method:'POST',path:'/operations/reservations',body:JSON.stringify({requestItemPublicId:'ITEM_UUID',componentPublicId:'COMPONENT_UUID'},null,2)},
 {label:'Inventory list',method:'GET',path:'/operations/inventory',body:''},
 {label:'Create inventory location',method:'POST',path:'/operations/inventory/locations',body:JSON.stringify({code:'QUAR-01',name:'Quarantine storage',type:'QUARANTINE'},null,2)},
 {label:'Move component to location',method:'POST',path:'/operations/inventory/movements',body:JSON.stringify({componentPublicId:'COMPONENT_UUID',locationPublicId:'LOCATION_UUID',reason:'Put away'},null,2)},
 {label:'Laboratory samples',method:'GET',path:'/operations/laboratory/samples',body:''},
 {label:'Create laboratory sample',method:'POST',path:'/operations/laboratory/samples',body:JSON.stringify({unitPublicId:'UNIT_UUID',sampleCode:'SAMPLE-001'},null,2)},
 {label:'Active test catalogue',method:'GET',path:'/operations/laboratory/test-catalog',body:''},
 {label:'Record sample test',method:'POST',path:'/operations/laboratory/samples/SAMPLE_UUID/tests',body:JSON.stringify({testCode:'APPROVED_TEST_CODE',runReference:'RUN-001',resultCode:'RESULT_AS_RECORDED'},null,2)},
 {label:'Review sample test run',method:'POST',path:'/operations/laboratory/test-runs/TEST_RUN_UUID/review',body:JSON.stringify({accepted:true,notes:'Independent review'},null,2)},
 {label:'Components list',method:'GET',path:'/operations/components',body:''},
 {label:'List component test results',method:'GET',path:'/operations/components/COMPONENT_UUID/tests',body:''},
 {label:'Process collected unit to quarantined component',method:'POST',path:'/operations/components/process',body:JSON.stringify({unitPublicId:'UNIT_UUID',componentCode:'COMP-001',componentTypeCode:'APPROVED_COMPONENT_CODE',volumeMl:250,expiresAt:'2027-01-01T00:00:00.000Z'},null,2)},
 {label:'Record component test',method:'POST',path:'/operations/components/COMPONENT_UUID/tests',body:JSON.stringify({testCode:'APPROVED_TEST_CODE',resultCode:'RESULT_AS_RECORDED',protocolVersion:'PROTOCOL-1'},null,2)},
 {label:'Review component test',method:'POST',path:'/operations/components/COMPONENT_UUID/tests/RESULT_UUID/review',body:JSON.stringify({accepted:true,notes:'Independent review'},null,2)},
 {label:'Authorize component release',method:'POST',path:'/operations/components/release',body:JSON.stringify({componentPublicId:'COMPONENT_UUID',reason:'Approved under local protocol',protocolVersion:'PROTOCOL-1'},null,2)},
 {label:'Issues list',method:'GET',path:'/operations/issues',body:''},
 {label:'Prepare issue from active reservations',method:'POST',path:'/operations/issues',body:JSON.stringify({requestPublicId:'REQUEST_UUID',reservationPublicIds:['RESERVATION_UUID']},null,2)},
 {label:'Authorize issue (different user)',method:'POST',path:'/operations/issues/ISSUE_UUID/authorize',body:'{}'},
 {label:'Record issue',method:'POST',path:'/operations/issues/ISSUE_UUID/record',body:'{}'},
 {label:'Create dispatch',method:'POST',path:'/operations/dispatches',body:JSON.stringify({issuePublicId:'ISSUE_UUID',carrierReference:'CARRIER-REF'},null,2)},
 {label:'Update dispatch status',method:'PATCH',path:'/operations/dispatches/DISPATCH_UUID/status',body:JSON.stringify({status:'DISPATCHED'},null,2)}
];
export default function OperationsPage(){
 const {token,user,loading}=useAuth();
 const [org,setOrg]=useState('');const [branch,setBranch]=useState('');
 const [choice,setChoice]=useState(0);const [path,setPath]=useState(presets[0].path);const [method,setMethod]=useState('GET');const [body,setBody]=useState('');
 const [result,setResult]=useState(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);

 function choose(index){setChoice(index);setPath(presets[index].path);setMethod(presets[index].method);setBody(presets[index].body);setError('');setResult(null);}
 async function execute(event){event.preventDefault();setBusy(true);setError('');setResult(null);
  try{
   let payload; if(body.trim())payload=JSON.parse(body);
   const response=await fetch(API+path,{method,credentials:'include',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Organization-Id':org,'X-Branch-Id':branch},body:payload===undefined?undefined:JSON.stringify(payload)});
   const data=response.status===204?null:await response.json().catch(()=>null);
   if(!response.ok)throw new Error(data?.error?.message||'Request failed ('+response.status+')');
   setResult(data);
  }catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 if(loading)return <main className="loading">Loading workspace…</main>;
 if(!token)return <main className="auth-shell"><section className="auth-panel"><div className="auth-card"><h2>Sign in required</h2><p className="muted">Sign in from the BloodLink home page to access operational workflows.</p><a href="/">Go to sign in →</a></div></section></main>;
 return <main className="app-shell" style={{display:'block',padding:24}}>
  <header className="topbar"><div><p className="eyebrow">BLOODLINK / OPERATIONS</p><h1>Branch operations workspace</h1><p className="muted">Signed in as {user?.fullName||user?.email}</p></div><a href="/">← Personal workspace</a></header>
  <section className="panel" style={{marginBottom:20}}><h2>Organization context</h2><p className="muted">Enter the public UUIDs for the active blood-bank organization and branch assigned to your account. Access remains permission-scoped by the API.</p><div className="profile-grid"><label className="field"><span>Organization public UUID</span><input value={org} onChange={e=>setOrg(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label><label className="field"><span>Branch public UUID</span><input value={branch} onChange={e=>setBranch(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label></div></section>
  <section className="panel"><div className="panel-heading"><div><p className="eyebrow">WORKFLOW ACTIONS</p><h2>Operations API workspace</h2><p className="muted">Choose an operation, replace example IDs with real public UUIDs from your environment, then run it.</p></div></div>
   <form onSubmit={execute} className="form-stack">
    <label className="field"><span>Operation</span><select value={choice} onChange={e=>choose(Number(e.target.value))}>{presets.map((p,i)=><option value={i} key={p.label}>{p.label}</option>)}</select></label>
    <div className="profile-grid"><label className="field"><span>HTTP method</span><select value={method} onChange={e=>setMethod(e.target.value)}>{['GET','POST','PATCH'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>API path</span><input value={path} onChange={e=>setPath(e.target.value)} required/></label></div>
    <label className="field"><span>JSON request body</span><textarea rows={8} value={body} onChange={e=>setBody(e.target.value)} placeholder="{}" spellCheck="false"/></label>
    <button className="primary-button" disabled={busy||!org||!branch}>{busy?'Running…':'Run operation'}</button>
   </form>
   {error&&<div className="alert error" style={{marginTop:16}}>{error}</div>}
   {result!==null&&<div style={{marginTop:18}}><h3>Response</h3><pre style={{whiteSpace:'pre-wrap',overflowX:'auto',background:'#101827',color:'#dbeafe',padding:16,borderRadius:12}}>{JSON.stringify(result,null,2)}</pre></div>}
  </section>
  <section className="notice-card" style={{marginTop:20}}><b>Safety and governance</b><p>Clinical result codes, protocols, donor eligibility, compatibility and component release criteria must be configured and approved by qualified blood-bank professionals. The software records decisions; it does not infer medical suitability. Component release is blocked without active required tests, independent accepted reviews and a distinct release authorizer. Role grants are intentionally not automatically applied.</p></section>
 </main>;
}
