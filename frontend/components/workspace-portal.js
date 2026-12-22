'use client';
import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {useAuth} from './auth-provider';
const API=process.env.NEXT_PUBLIC_API_BASE_URL||'http://localhost:4000/api/v1';
async function call(path,ctx={},method='GET',body){
 const r=await fetch(API+path,{method,credentials:'include',headers:{Authorization:'Bearer '+ctx.token,...(body?{'Content-Type':'application/json'}:{}),...(ctx.org?{'X-Organization-Id':ctx.org}:{}),...(ctx.branch?{'X-Branch-Id':ctx.branch}:{})},body:body?JSON.stringify(body):undefined});
 const d=r.status===204?null:await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.error?.message||'Request failed ('+r.status+')');return d?.data??d;
}
function SelectField({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function DataTable({rows,cols}){return rows.length?<div className="table-wrap"><table><thead><tr>{cols.map(c=><th key={c.k}>{c.t}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.publicId||r.reservationPublicId||r.itemPublicId||r.requestNumber||r.componentCode||i}>{cols.map(c=><td key={c.k}>{c.render?c.render(r):String(r[c.k]??'—')}</td>)}</tr>)}</tbody></table></div>:<div className="empty-state">No records are available for this selection.</div>}
export default function WorkspacePortal({type}){
 const {token,user,loading,signOut}=useAuth();const router=useRouter();const orgs=user?.organizations||[];
 const eligible=orgs.filter(o=>type==='hospital'?o.organizationType==='HOSPITAL':type==='blood-bank'?o.organizationType==='BLOOD_BANK':true);
 const [org,setOrg]=useState(''),[branch,setBranch]=useState(''),[branches,setBranches]=useState([]),[tab,setTab]=useState(type==='platform'?'organizations':type==='hospital'?'overview':'appointments');
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState(''),[status,setStatus]=useState('');
 const hasWorkspaceAccess=type==='platform'?!!user?.platformRoles?.length:eligible.length>0;
 useEffect(()=>{if(!loading&&token&&user&&!hasWorkspaceAccess){const fallback=user.platformRoles?.length?'/owner':orgs.some(o=>o.organizationType==='BLOOD_BANK')?'/blood_bank':orgs.some(o=>o.organizationType==='HOSPITAL')?'/hospital':'/donor';router.replace(fallback);}},[loading,token,user,hasWorkspaceAccess,router]);
 const selected=eligible.find(o=>o.publicId===org)||eligible[0];const branchList=branches.filter(b=>!selected||(b.organizationPublicId===selected.publicId&&(selected.organizationWide||!selected.branches?.length||selected.branches.some(x=>x.publicId===b.branchPublicId))));const selectedBranch=branchList.find(b=>b.branchPublicId===branch)||branchList[0];
 const ctx={token,org:selected?.publicId,branch:selectedBranch?.branchPublicId,permissions:selected?.permissions||[],demoSuperUserMode:!!user?.demoSuperUserMode&&selected?.roles?.includes('BLOOD_BANK_SUPER_USER')};
 const tabs=type==='blood-bank'?[['appointments','Appointments'],['requests','Blood requests'],['inventory','Inventory'],['laboratory','Laboratory'],['components','Components'],['issues','Issues & dispatch']]:type==='hospital'?[['overview','Overview'],['requests','Blood requests'],['deliveries','Deliveries'],['departments','Departments'],['users','Users'],['integrations','ERP / HIS']]:[['organizations','Organizations']];
 const load=useCallback(async()=>{
  if(!token)return;setBusy(true);setError('');
  try{
   let path='';
   if(type==='platform')path='/organizations/platform/directory?'+new URLSearchParams({search,status});
   else if(type==='hospital'){if(!ctx.org){setRows([]);return;}path=tab==='departments'?'/organizations/'+ctx.org+'/departments':tab==='users'?'/organizations/'+ctx.org+'/memberships':tab==='deliveries'?'/operations/deliveries/hospital':'/operations/requests/hospital';}
   else {if(!ctx.org||!ctx.branch){setRows([]);return;}path=({appointments:'/appointments',requests:'/operations/requests/queue',inventory:'/operations/inventory',laboratory:'/operations/laboratory/samples',components:'/operations/components',issues:'/operations/issues'})[tab]||'/appointments';}
   const data=await call(path,ctx);setRows(Array.isArray(data)?data:[]);
  }catch(e){setError(e.message);setRows([]);}finally{setBusy(false);}
 },[token,type,tab,ctx.org,ctx.branch,search,status]);
 useEffect(()=>{if(token)call('/appointments/branches',{token}).then(x=>setBranches(Array.isArray(x)?x:[])).catch(()=>setBranches([]));},[token]);
 useEffect(()=>{if(eligible.length&&!org)setOrg(eligible[0].publicId);},[eligible,org]);
 useEffect(()=>{if(selected?.branches?.length&&!branch)setBranch(selected.branches[0].publicId);},[selected,branch]);
 useEffect(()=>{load();},[load]);
 async function action(path,method,body){setBusy(true);setError('');setNotice('');try{await call(path,ctx,method,body);setNotice('Action completed successfully.');await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
 if(loading)return <main className="loading">Loading workspace…</main>;
 if(!token){const destination=type==='blood-bank'?'/blood_bank':type==='hospital'?'/hospital':'/owner';return <main className="auth-shell"><section className="auth-panel"><div className="auth-card"><h2>Sign in required</h2><p className="muted">Sign in once to continue to this workspace. Your account access will be checked before it opens.</p><a className="primary-button" href={'/login?next='+encodeURIComponent(destination)}>Continue to sign in →</a><p className="switch-mode"><a href="/">Back to BloodLink home</a></p></div></section></main>;}
 return <main className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">✚</span> BloodLink</div><div className="workspace-label">{type.toUpperCase()} WORKSPACE</div><nav>{tabs.map(([id,label])=><button key={id} className={tab===id?'nav-item active':'nav-item'} onClick={()=>setTab(id)}>{label}</button>)}</nav><div className="sidebar-bottom"><div className="security-note"><span>●</span><div><b>Scoped access</b><small>Permission checked by server</small></div></div><button className="logout-button" onClick={signOut}>Sign out</button></div></aside>
 <section className="main-area"><header className="topbar"><div><p className="eyebrow">BLOODLINK / {type.toUpperCase()}</p><h1>{tabs.find(x=>x[0]===tab)?.[1]}</h1></div><div className="user-chip"><span className="avatar">{(user?.fullName||'U').slice(0,1)}</span><span><b>{user?.fullName}</b><small>{user?.email}</small></span></div></header><div className="content">
 {ctx.demoSuperUserMode&&<div className="notice-card"><b>DEMO SUPER USER MODE ACTIVE</b><p>This single login has Blood Bank workflow permissions for this organization and branch. Same-user approvals are recorded as DEMO and are not clinical authorizations. This mode is disabled in production.</p></div>}
 {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
 {type!=='platform'&&<div className="panel"><div className="profile-grid"><SelectField label={type==='hospital'?'Hospital':'Blood bank'}><select value={selected?.publicId||''} onChange={e=>{setOrg(e.target.value);setBranch('');}}><option value="">Select organization</option>{eligible.map(o=><option key={o.publicId} value={o.publicId}>{o.name}</option>)}</select></SelectField>{type==='blood-bank'&&<SelectField label="Branch"><select value={selectedBranch?.branchPublicId||''} onChange={e=>setBranch(e.target.value)}><option value="">Select branch</option>{branchList.map(b=><option key={b.branchPublicId} value={b.branchPublicId}>{b.branchName} · {b.city||''}</option>)}</select></SelectField>}</div>{!eligible.length&&<p className="muted">No active organization membership is linked to this account. Ask your organization administrator to invite you and assign an appropriate role.</p>}</div>}
 {type==='blood-bank'&&<><div className="welcome-card"><div><p className="eyebrow">BLOOD BANK OPERATIONS</p><h2>{selectedBranch?.branchName||'Choose a branch'}</h2><p>Manage donor visits, testing, stock and request fulfilment.</p></div><div className="welcome-symbol">✚</div></div><div className="metric-grid"><div className="metric-card"><span>Current queue</span><strong>{rows.length}</strong><small>Records in this view</small></div><div className="metric-card"><span>Blood bank</span><strong>{selected?.name||'—'}</strong><small>Authorized organization</small></div><div className="metric-card"><span>Branch</span><strong>{selectedBranch?.branchName||'—'}</strong><small>Operating location</small></div></div><div className="panel"><div className="panel-heading"><div><p className="eyebrow">OPERATIONAL QUEUE</p><h2>{tabs.find(x=>x[0]===tab)?.[1]}</h2><p className="muted">Actions use selected records. Internal IDs remain hidden.</p></div><button className="secondary-button" onClick={load} disabled={busy}>Refresh</button></div>
 {tab==='appointments'&&<AppointmentSlotCreator ctx={ctx} busy={busy} onError={setError} onNotice={setNotice} onCreated={load}/>}
 {tab==='appointments'?<DataTable rows={rows} cols={[{k:'donorName',t:'Donor'},{k:'appointmentStartAt',t:'Appointment',render:r=>new Date(r.appointmentStartAt).toLocaleString()},{k:'status',t:'Status'},{k:'action',t:'Action',render:r=><AppointmentActions row={r} ctx={ctx} busy={busy} onRefresh={load} onError={setError} onNotice={setNotice}/>}]}/>
 :tab==='requests'?<RequestAllocationWorkspace ctx={ctx} rows={rows} onError={setError} onNotice={setNotice} onRefresh={load}/>
 :tab==='inventory'?<InventoryWorkspace ctx={ctx} rows={rows} busy={busy} onError={setError} onNotice={setNotice} onRefresh={load}/>
 :tab==='laboratory'?<LaboratoryWorkspace ctx={ctx} onError={setError} onNotice={setNotice} onRefresh={load}/>
 :tab==='components'?<ComponentWorkspace ctx={ctx} onError={setError} onNotice={setNotice} onRefresh={load}/>
 :<IssueDispatchWorkspace ctx={ctx} rows={rows} busy={busy} onError={setError} onNotice={setNotice} onRefresh={load}/>}</div></>}
 {type==='hospital'&&<><div className="welcome-card"><div><p className="eyebrow">HOSPITAL SERVICES</p><h2>{selected?.name||'Your hospital'}</h2><p>Manage hospital requests and delivery tracking.</p></div><div className="welcome-symbol">✚</div></div>{tab==='overview'&&<div className="metric-grid"><div className="metric-card"><span>Requests</span><strong>{rows.length}</strong><small>Hospital requests</small></div><div className="metric-card"><span>Roles</span><strong>{selected?.roles?.join(', ')||'—'}</strong><small>Authorized roles</small></div><div className="metric-card"><span>Workspace</span><strong>Hospital</strong><small>Organization scoped</small></div></div>}
 {tab==='overview'&&<div className="panel"><h2>Recent requests</h2><DataTable rows={rows} cols={[{k:'requestNumber',t:'Request'},{k:'urgency',t:'Urgency'},{k:'status',t:'Status'},{k:'fulfillingBloodBank',t:'Blood bank'},{k:'requestedAt',t:'Submitted',render:r=>new Date(r.requestedAt).toLocaleString()}]}/></div>}
 {tab==='requests'&&<HospitalRequest ctx={ctx} branches={branches} done={async msg=>{setNotice(msg);await load();}} fail={setError}/>}
 {tab==='deliveries'&&<HospitalDeliveries ctx={ctx} rows={rows} busy={busy} onRefresh={load} onError={setError} onNotice={setNotice}/>}
 {tab==='departments'&&<div className="panel"><h2>Departments</h2><p className="muted">Department list is available to users with department-management permission.</p><DataTable rows={rows} cols={[{k:'name',t:'Department'},{k:'departmentCode',t:'Code'},{k:'status',t:'Status'}]}/></div>}
 {tab==='users'&&<><div className="metric-grid"><div className="metric-card"><span>Total memberships</span><strong>{rows.length}</strong><small>All membership states</small></div><div className="metric-card"><span>Active members</span><strong>{rows.filter(x=>x.status==='ACTIVE').length}</strong><small>Currently active</small></div><div className="metric-card"><span>Invited / pending</span><strong>{rows.filter(x=>x.status==='INVITED').length}</strong><small>Awaiting activation</small></div><div className="metric-card"><span>Suspended / ended</span><strong>{rows.filter(x=>x.status==='SUSPENDED'||x.status==='ENDED').length}</strong><small>Not currently active</small></div></div><div className="panel"><div className="panel-heading"><h2>Hospital users</h2><button className="secondary-button" onClick={load} disabled={busy}>Refresh</button></div><DataTable rows={rows} cols={[{k:'fullName',t:'Name'},{k:'email',t:'Email'},{k:'accountStatus',t:'Account'},{k:'status',t:'Membership'},{k:'roles',t:'Hospital roles'}]}/></div></>}
 {tab==='integrations'&&<div className="panel"><h2>ERP / HIS integration</h2><p className="muted">Your authorized integration administrators can manage API clients and rotate credentials. Secrets are only shown at creation or rotation.</p><a href="http://localhost:4000/api-docs" target="_blank" rel="noreferrer">Open API documentation →</a></div>}</>}
 {type==='platform'&&<><div className="welcome-card"><div><p className="eyebrow">PLATFORM GOVERNANCE</p><h2>Organization network</h2><p>Manage participating organizations without automatic access to clinical records.</p></div><div className="welcome-symbol">✚</div></div><div className="panel"><div className="profile-grid"><SelectField label="Search organizations"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Organization name or city"/></SelectField><SelectField label="Status"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['PENDING_APPROVAL','ACTIVE','SUSPENDED','CLOSED'].map(s=><option key={s}>{s}</option>)}</select></SelectField></div><button className="primary-button" onClick={load}>Search</button></div><div className="panel"><div className="panel-heading"><h2>Organizations</h2><span className="count-pill">{rows.length}</span></div><DataTable rows={rows} cols={[{k:'displayName',t:'Organization'},{k:'organizationType',t:'Type'},{k:'city',t:'City'},{k:'status',t:'Status'},{k:'activeMembers',t:'Members'},{k:'branchCount',t:'Branches'}]}/></div></>}
 <div className="notice-card"><b>Clinical safeguards</b><p>Eligibility, test interpretation, compatibility and component release must follow approved professional policies. BloodLink records authorized decisions; it does not make clinical decisions.</p></div></div><footer className="footer">BloodLink · Role-based access · Traceable workflows</footer></section></main>;
}

function InventoryWorkspace({ctx,rows,busy,onError,onNotice,onRefresh}){
 const [locations,setLocations]=useState([]),[selectedLocation,setSelectedLocation]=useState(''),[selectedComponent,setSelectedComponent]=useState(''),[reason,setReason]=useState('');
 const [code,setCode]=useState(''),[name,setName]=useState(''),[type,setType]=useState('STORAGE'),[saving,setSaving]=useState(false);
 const canManage=ctx.permissions.includes('inventory.location.manage');
 const selectedComponentRow=rows.find(x=>x.publicId===selectedComponent);
 const reload=useCallback(async()=>{try{const data=await call('/operations/inventory/locations',ctx);setLocations(Array.isArray(data)?data:[]);}catch(e){onError(e.message);}},[ctx.token,ctx.org,ctx.branch,ctx.permissions.join('|')]);
 useEffect(()=>{reload();},[reload]);
 async function createLocation(e){e.preventDefault();setSaving(true);onError('');try{await call('/operations/inventory/locations',ctx,'POST',{code:code.trim(),name:name.trim(),type});setCode('');setName('');onNotice('Inventory location created.');await reload();}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function move(e){e.preventDefault();setSaving(true);onError('');try{await call('/operations/inventory/movements',ctx,'POST',{componentPublicId:selectedComponent,locationPublicId:selectedLocation,reason:reason.trim()||undefined});setReason('');onNotice('Component location updated and inventory movement audited.');await onRefresh();await reload();}catch(e){onError(e.message);}finally{setSaving(false);}}
 return <div className="stack">
  <div className="notice-card"><b>Inventory traceability</b><p>Only RELEASED components can be placed in STORAGE locations. QUARANTINED components can only be moved to QUARANTINE locations. Demo-derived components remain labelled DEMO — NOT CLINICAL and are not clinically eligible.</p></div>
  {canManage&&<form className="profile-grid" onSubmit={createLocation}>
   <h3 style={{gridColumn:'1/-1'}}>Create branch storage location</h3>
   <label className="field"><span>Location code</span><input required maxLength="40" value={code} onChange={e=>setCode(e.target.value)} placeholder="e.g. DEMO-COLD-01"/></label>
   <label className="field"><span>Location name</span><input required maxLength="120" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Demo cold storage"/></label>
   <label className="field"><span>Location type</span><select value={type} onChange={e=>setType(e.target.value)}>{['STORAGE','QUARANTINE','PROCESSING','DISPATCH','OTHER'].map(x=><option key={x}>{x}</option>)}</select></label>
   <div className="form-actions"><button className="primary-button" disabled={saving||!code.trim()||!name.trim()}>Create location</button></div>
  </form>}
  <h3>Branch locations</h3>
  <DataTable rows={locations} cols={[{k:'code',t:'Code'},{k:'name',t:'Location'},{k:'type',t:'Type'},{k:'status',t:'Status'}]}/>
  {canManage&&<form className="profile-grid" onSubmit={move}>
   <h3 style={{gridColumn:'1/-1'}}>Move component to location</h3>
   <label className="field"><span>Component</span><select required value={selectedComponent} onChange={e=>{setSelectedComponent(e.target.value);setSelectedLocation('');}}><option value="">Select component</option>{rows.filter(x=>['RELEASED','QUARANTINED','PROCESSING'].includes(x.status)).map(x=><option key={x.publicId} value={x.publicId}>{x.componentCode} · {x.componentTypeCode} · {x.status}{x.isDemo||x.releaseMode==='DEMO'||x.bloodGroupVerificationMode==='DEMO'?' · DEMO — NOT CLINICAL':''}</option>)}</select></label>
   <label className="field"><span>Destination location</span><select required value={selectedLocation} onChange={e=>setSelectedLocation(e.target.value)}><option value="">Select location</option>{locations.filter(x=>x.status==='ACTIVE'&&x.publicId!==selectedComponentRow?.locationPublicId).map(x=><option key={x.publicId} value={x.publicId}>{x.code} · {x.name} ({x.type})</option>)}</select></label>
   {selectedComponentRow?.locationName&&<p className="muted" style={{gridColumn:'1/-1'}}>Current location: {selectedComponentRow.locationName}. It is excluded from destination choices because a component cannot be moved to its existing location.</p>}
   <label className="field"><span>Movement reason (optional)</span><input maxLength="500" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Demo stock placement"/></label>
   <div className="form-actions"><button className="primary-button" disabled={saving||!selectedComponent||!selectedLocation||selectedLocation===selectedComponentRow?.locationPublicId}>Record movement</button></div>
  </form>}
  <div className="panel-heading"><h3>Component stock</h3><button className="secondary-button" onClick={()=>{onRefresh();reload();}} disabled={busy||saving}>Refresh</button></div>
  <DataTable rows={rows} cols={[{k:'componentCode',t:'Component'},{k:'componentTypeCode',t:'Type'},{k:'bloodGroup',t:'Blood group'},{k:'status',t:'Status'},{k:'locationName',t:'Storage location'},{k:'expiresAt',t:'Expiry',render:r=>r.expiresAt?new Date(r.expiresAt).toLocaleString():'—'},{k:'demo',t:'Demo status',render:r=>r.isDemo||r.releaseMode==='DEMO'||r.bloodGroupVerificationMode==='DEMO'?'DEMO — NOT CLINICAL':'—'}]}/>
 </div>;
}


function RequestAllocationWorkspace({ctx,rows,onError,onNotice,onRefresh}){
 const [selected,setSelected]=useState(''),[items,setItems]=useState([]),[stock,setStock]=useState([]),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[components,setComponents]=useState({});
 const demo=ctx.demoSuperUserMode;
 async function choose(id){setSelected(id);setItems([]);setLoading(true);onError('');try{const [detail,inventory]=await Promise.all([call('/operations/requests/'+id+'/items',ctx),call('/operations/inventory',ctx)]);setItems(Array.isArray(detail)?detail:[]);setStock(Array.isArray(inventory)?inventory:[]);}catch(e){onError(e.message);}finally{setLoading(false);}}
 async function operationalReview(){setSaving(true);onError('');try{await call('/operations/requests/'+selected+'/review',ctx,'POST',{decision:'APPROVE',notes:demo?'Approved for the controlled demo workflow.':'Operational review completed.',policyVersion:demo?'DEMO-OPS-1':'OPS-1'});onNotice(demo?'Request operationally approved in demo workflow. This is not clinical allocation authorization.':'Request operationally approved.');await onRefresh();await choose(selected);}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function demoReview(item){setSaving(true);onError('');try{await call('/operations/requests/'+selected+'/items/'+item.itemPublicId+'/demo-allocation-review',ctx,'POST',{decision:'APPROVE',notes:'Single-login demonstration allocation review; not a clinical compatibility decision.',policyVersion:'DEMO-ALLOCATION-1'});onNotice('DEMO allocation review recorded. Not a clinical authorization.');await choose(selected);}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function reserve(item){const componentPublicId=components[item.itemPublicId];if(!componentPublicId)return;setSaving(true);onError('');try{const result=await call('/operations/reservations',ctx,'POST',{requestItemPublicId:item.itemPublicId,componentPublicId});onNotice('Demo stock reserved. Reservation '+result.reservationPublicId+'. This is not clinical allocation.');await choose(selected);await onRefresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 const selectedRequest=rows.find(x=>x.publicId===selected);
 function candidates(item){return stock.filter(x=>x.status==='RELEASED'&&x.releaseMode==='DEMO'&&x.componentTypeCode===item.componentTypeCode&&(!item.bloodGroup||x.bloodGroup===item.bloodGroup));}
 return <div className="stack">
  {demo&&<div className="notice-card"><b>DEMO REQUEST FULFILMENT — NOT CLINICAL</b><p>Operational approval and demo allocation review are separate records. Demo allocation can reserve only demo-released stock. No compatibility determination, clinical authorization or patient-use permission is created.</p></div>}
  <h3>Blood request queue</h3>
  <DataTable rows={rows} cols={[{k:'requestNumber',t:'Request'},{k:'channel',t:'Channel'},{k:'urgency',t:'Urgency'},{k:'status',t:'Status'},{k:'itemCount',t:'Items'},{k:'open',t:'Action',render:r=><button className="secondary-button" onClick={()=>choose(r.publicId)}>View items</button>}]}/>
  {selectedRequest&&<div className="panel">
   <div className="panel-heading"><div><h3>{selectedRequest.requestNumber}</h3><p className="muted">{selectedRequest.urgency} · {selectedRequest.status}</p></div><button className="secondary-button" onClick={()=>{setSelected('');setItems([]);}}>Close</button></div>
   {['SUBMITTED','UNDER_REVIEW','ON_HOLD'].includes(selectedRequest.status)&&<button className="primary-button" disabled={saving||!ctx.permissions.includes('request.approve')} onClick={operationalReview}>Approve operational request</button>}
   {loading?<p className="muted">Loading request items…</p>:<DataTable rows={items} cols={[
    {k:'componentTypeCode',t:'Component type'},{k:'bloodGroup',t:'Requested group'},{k:'requestedUnits',t:'Units'},{k:'fulfilledUnits',t:'Fulfilled'},{k:'itemStatus',t:'Item status'},
    {k:'demoReview',t:'Demo allocation',render:r=><button className="secondary-button" disabled={!demo||saving||!['APPROVED','PARTIALLY_FULFILLED'].includes(selectedRequest.status)} onClick={()=>demoReview(r)}>Record demo review</button>},
    {k:'reservation',t:'Reserve demo stock',render:r=><div className="inline-actions"><select value={components[r.itemPublicId]||''} onChange={e=>setComponents(v=>({...v,[r.itemPublicId]:e.target.value}))}><option value="">Select matching demo stock</option>{candidates(r).map(x=><option key={x.publicId} value={x.publicId}>{x.componentCode} · {x.bloodGroup} · {x.locationName||'No location'}</option>)}</select><button className="secondary-button" disabled={!demo||saving||!components[r.itemPublicId]} onClick={()=>reserve(r)}>Reserve</button></div>}
   ]}/>}
  </div>}
  <div className="notice-card"><b>Production control</b><p>Production reservation still requires an independent qualified clinical allocation review recorded against the approved policy version. This demo screen never substitutes a demo review for that requirement.</p></div>
 </div>;
}

function IssueDispatchWorkspace({ctx,rows,busy,onError,onNotice,onRefresh}){
 const [reservations,setReservations]=useState([]),[selectedRequest,setSelectedRequest]=useState(''),[selectedReservations,setSelectedReservations]=useState([]),[saving,setSaving]=useState(false),[carrierReference,setCarrierReference]=useState(''),[deliveryReceiver,setDeliveryReceiver]=useState({}),[deliveryCondition,setDeliveryCondition]=useState({}),[deliveryNotes,setDeliveryNotes]=useState({});
 const canPrepare=ctx.permissions.includes('issue.prepare'),canAuthorize=ctx.permissions.includes('issue.authorize'),canRecord=ctx.permissions.includes('issue.record'),canDispatch=ctx.permissions.includes('dispatch.create'),canUpdateDispatch=ctx.permissions.includes('dispatch.record');
 const refresh=useCallback(async()=>{if(!ctx.org||!ctx.branch)return;try{const data=await call('/operations/issues/reservations',ctx);setReservations(Array.isArray(data)?data:[]);}catch(e){onError(e.message);}},[ctx.token,ctx.org,ctx.branch]);
 useEffect(()=>{refresh();},[refresh]);
 const requestGroups=Object.values(reservations.reduce((acc,r)=>{(acc[r.requestPublicId]??={requestPublicId:r.requestPublicId,requestNumber:r.requestNumber,urgency:r.urgency,items:[]}).items.push(r);return acc;},{}));
 const activeGroup=requestGroups.find(x=>x.requestPublicId===selectedRequest);
 function toggle(id,checked){setSelectedReservations(v=>checked?[...v,id]:v.filter(x=>x!==id));}
 async function prepare(){if(!activeGroup||!selectedReservations.length)return;setSaving(true);onError('');try{await call('/operations/issues',ctx,'POST',{requestPublicId:selectedRequest,reservationPublicIds:selectedReservations});setSelectedReservations([]);setSelectedRequest('');onNotice('Issue prepared. Preparation is not authorization.');await onRefresh();await refresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function issueAction(id,action){setSaving(true);onError('');try{const result=await call('/operations/issues/'+id+'/'+action,ctx,'POST',{});onNotice(action==='demo-authorize'?'Issue authorized in DEMO mode — NOT CLINICAL.':action==='authorize'?'Issue independently authorized.': 'Issue recorded: '+result.status+'. '+(result.authorizationMode==='DEMO'?'DEMO — NOT CLINICAL.':''));await onRefresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function createDispatch(issuePublicId){setSaving(true);onError('');try{await call('/operations/dispatches',ctx,'POST',{issuePublicId,carrierReference:carrierReference.trim()||undefined});setCarrierReference('');onNotice('Dispatch record prepared.');await onRefresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function dispatchStatus(id,status){setSaving(true);onError('');try{await call('/operations/dispatches/'+id+'/status',ctx,'PATCH',{status});onNotice('Dispatch status updated to '+status+'.');await onRefresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 async function demoDelivery(id){const name=(deliveryReceiver[id]||'').trim();if(!name){onError('Enter the simulated receiving staff name.');return;}setSaving(true);onError('');try{const result=await call('/operations/dispatches/'+id+'/demo-delivery',ctx,'POST',{receivedByName:name,conditionCode:deliveryCondition[id]||'RECEIVED_IN_GOOD_CONDITION',notes:(deliveryNotes[id]||'').trim()||undefined});onNotice('Simulated delivery recorded: '+result.status+' — DEMO, NOT CLINICAL.');await onRefresh();}catch(e){onError(e.message);}finally{setSaving(false);}}
 return <div className="stack">
  {ctx.demoSuperUserMode&&<div className="notice-card"><b>DEMO ISSUE & DISPATCH — NOT CLINICAL</b><p>Demo issue authorization is a separate, audited demo action. It does not establish clinical authorization or permission for patient use. Production authorization continues to require a different qualified user from the preparer.</p></div>}
  <section className="panel">
   <div className="panel-heading"><div><h3>Prepare issue from active reservations</h3><p className="muted">Select reservations belonging to one approved request. Only active reservations appear.</p></div><button className="secondary-button" disabled={saving||busy} onClick={refresh}>Refresh stock reservations</button></div>
   {!canPrepare?<p className="muted">Your account does not have issue preparation permission.</p>:requestGroups.length===0?<div className="empty-state">No active reservations are waiting for issue preparation.</div>:<>
    <label className="field"><span>Approved blood request</span><select value={selectedRequest} onChange={e=>{setSelectedRequest(e.target.value);setSelectedReservations([]);}}><option value="">Select request</option>{requestGroups.map(g=><option key={g.requestPublicId} value={g.requestPublicId}>{g.requestNumber} · {g.urgency} · {g.items.length} active reservation(s)</option>)}</select></label>
    {activeGroup&&<><DataTable rows={activeGroup.items} cols={[
     {k:'componentCode',t:'Reserved component'},{k:'componentTypeCode',t:'Type'},{k:'bloodGroup',t:'Group'},{k:'componentStatus',t:'Component status'},{k:'reservationStatus',t:'Reservation'},{k:'expiresAt',t:'Expiry',render:r=>r.expiresAt?new Date(r.expiresAt).toLocaleString():'—'},{k:'select',t:'Select',render:r=><input type="checkbox" checked={selectedReservations.includes(r.reservationPublicId)} onChange={e=>toggle(r.reservationPublicId,e.target.checked)} aria-label={'Select '+r.componentCode}/>}
    ]}/><button className="primary-button" disabled={saving||!selectedReservations.length} onClick={prepare}>Prepare issue ({selectedReservations.length})</button></>}
   </>}
  </section>
  <section className="panel">
   <div className="panel-heading"><div><h3>Issue register</h3><p className="muted">Preparation, authorization and issue recording are separate audited events.</p></div><button className="secondary-button" disabled={busy||saving} onClick={onRefresh}>Refresh</button></div>
   {rows.length===0?<div className="empty-state">No issues have been prepared for this branch.</div>:<div className="stack">{rows.map(issue=><article className="panel" key={issue.publicId}>
    <div className="panel-heading"><div><b>{issue.issueNumber}</b><p className="muted">{issue.requestNumber} · {issue.status}</p></div><span className="count-pill">{issue.authorizationMode==='DEMO'?'DEMO — NOT CLINICAL':issue.authorizationMode||'NOT AUTHORIZED'}</span></div>
    <p className="muted">Prepared by: {issue.preparedBy||'—'} · Authorized by: {issue.authorizedBy||'—'}</p>
    {issue.status==='PREPARED'&&<div className="inline-actions">{ctx.demoSuperUserMode&&canAuthorize&&<button className="primary-button" disabled={saving} onClick={()=>issueAction(issue.publicId,'demo-authorize')}>Demo authorize — not clinical</button>}{!ctx.demoSuperUserMode&&canAuthorize&&<button className="secondary-button" disabled={saving} onClick={()=>issueAction(issue.publicId,'authorize')}>Independent authorization</button>}</div>}
    {issue.status==='AUTHORIZED'&&<div className="inline-actions">{canRecord&&<button className="primary-button" disabled={saving} onClick={()=>issueAction(issue.publicId,'record')}>Record issue</button>}</div>}
    {issue.status==='ISSUED'&&!issue.dispatchPublicId&&<div className="inline-actions">{canDispatch&&<><input value={carrierReference} onChange={e=>setCarrierReference(e.target.value)} maxLength="120" placeholder="Carrier reference (optional)"/><button className="primary-button" disabled={saving} onClick={()=>createDispatch(issue.publicId)}>Prepare dispatch</button></>}</div>}
    {issue.dispatchPublicId&&<div className="stack"><p><b>Dispatch {issue.dispatchNumber}</b> · {issue.dispatchStatus} {issue.authorizationMode==='DEMO'?'· DEMO — NOT CLINICAL':''}</p><div className="inline-actions">{issue.dispatchStatus==='PREPARED'&&canUpdateDispatch&&<button className="secondary-button" disabled={saving} onClick={()=>dispatchStatus(issue.dispatchPublicId,'DISPATCHED')}>Mark dispatched</button>}{issue.dispatchStatus==='DISPATCHED'&&canUpdateDispatch&&<button className="secondary-button" disabled={saving} onClick={()=>dispatchStatus(issue.dispatchPublicId,'IN_TRANSIT')}>Mark in transit</button>}</div>{issue.dispatchStatus==='IN_TRANSIT'&&ctx.demoSuperUserMode&&canUpdateDispatch&&issue.authorizationMode==='DEMO'&&<div className="profile-grid"><label className="field"><span>Simulated hospital receiver</span><input value={deliveryReceiver[issue.dispatchPublicId]||''} maxLength="160" onChange={e=>setDeliveryReceiver(v=>({...v,[issue.dispatchPublicId]:e.target.value}))} placeholder="Demo receiving staff name"/></label><label className="field"><span>Simulated delivery condition</span><select value={deliveryCondition[issue.dispatchPublicId]||'RECEIVED_IN_GOOD_CONDITION'} onChange={e=>setDeliveryCondition(v=>({...v,[issue.dispatchPublicId]:e.target.value}))}><option value="RECEIVED_IN_GOOD_CONDITION">Received in good condition</option><option value="DAMAGED">Damaged</option><option value="PARTIAL">Partial delivery</option></select></label><label className="field" style={{gridColumn:'1/-1'}}><span>Delivery notes (optional)</span><input value={deliveryNotes[issue.dispatchPublicId]||''} maxLength="1000" onChange={e=>setDeliveryNotes(v=>({...v,[issue.dispatchPublicId]:e.target.value}))} placeholder="Simulated receipt notes"/></label><div className="form-actions"><button className="primary-button" disabled={saving||!(deliveryReceiver[issue.dispatchPublicId]||'').trim()} onClick={()=>demoDelivery(issue.dispatchPublicId)}>Confirm demo delivery — not clinical</button></div></div>}</div>}
   </article>)}</div>}
  </section>
  <div className="notice-card"><b>Clinical and transport safeguards</b><p>Demo records are simulated and must never be used for patient care. Real clinical authorization remains independent. Production receipt is confirmed by an authorized hospital receiver. In Demo Super User mode, the same blood-bank login can record a simulated receipt, explicitly marked DEMO — NOT CLINICAL.</p></div>
 </div>;
}

function AppointmentSlotCreator({ctx,busy,onError,onNotice,onCreated}){
 const [open,setOpen]=useState(false);
 const [startsAt,setStartsAt]=useState('');
 const [endsAt,setEndsAt]=useState('');
 const [capacity,setCapacity]=useState('5');
 const [saving,setSaving]=useState(false);
 async function submit(e){
  e.preventDefault();onError('');
  const start=new Date(startsAt),end=new Date(endsAt);
  if(Number.isNaN(start.getTime())||Number.isNaN(end.getTime())||start<=new Date()||end<=start){onError('Choose a future start time and an end time after the start.');return;}
  setSaving(true);
  try{
   const slot=await call('/appointments/slots',ctx,'POST',{startsAt:start.toISOString(),endsAt:end.toISOString(),capacity:Number(capacity)});
   setStartsAt('');setEndsAt('');setCapacity('5');setOpen(false);
   onNotice('Appointment slot created successfully. Capacity: '+slot.capacity+'. Donors can now book this slot from the public appointment flow.');
   await onCreated();
  }catch(err){onError(err.message);}finally{setSaving(false);}
 }
 return <section className="slot-creator">
  <div className="panel-heading"><div><b>Create donor appointment slots</b><p className="muted">Publish an available date and time for donors at the selected branch.</p></div><button type="button" className="primary-button" onClick={()=>setOpen(v=>!v)} disabled={!ctx.org||!ctx.branch||busy}>{open?'Close':'Create slot'}</button></div>
  {open&&<form className="profile-grid" onSubmit={submit}>
   <label className="field"><span>Starts at</span><input type="datetime-local" required value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></label>
   <label className="field"><span>Ends at</span><input type="datetime-local" required value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label>
   <label className="field"><span>Donor capacity</span><input type="number" required min="1" max="100" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label>
   <div className="form-actions"><button className="primary-button" disabled={saving||busy}>{saving?'Creating…':'Publish appointment slot'}</button></div>
  </form>}
 </section>;
}

function AppointmentActions({row,ctx,busy,onRefresh,onError,onNotice}){
 const [mode,setMode]=useState('');
 const [outcome,setOutcome]=useState('ELIGIBLE');
 const [protocolVersion,setProtocolVersion]=useState('DEMO-POLICY-1');
 const [reasonCode,setReasonCode]=useState('');
 const [assessmentNotes,setAssessmentNotes]=useState('');
 const [donationCode,setDonationCode]=useState('');
 const [unitCode,setUnitCode]=useState('');
 const [volume,setVolume]=useState('450');
 const [notes,setNotes]=useState('');
 const [saving,setSaving]=useState(false);
 async function submitAssessment(e){
  e.preventDefault();setSaving(true);onError('');
  try{
   await call('/appointments/'+row.publicId+'/assessment',ctx,'POST',{outcome,protocolVersion,reasonCode:reasonCode||undefined,notes:assessmentNotes||undefined});
   if(outcome==='ELIGIBLE'){setMode('collection');onNotice('Eligibility assessment recorded. Complete the collection record when the authorized medical decision permits donation.');}
   else {setMode('');onNotice('Assessment recorded. Collection is not available because the outcome is '+outcome+'.');}
   await onRefresh();
  }catch(err){onError(err.message);}finally{setSaving(false);}
 }
 async function submitCollection(e){
  e.preventDefault();setSaving(true);onError('');
  try{
   const result=await call('/donations',ctx,'POST',{donorPublicId:row.donorPublicId,appointmentPublicId:row.publicId,donationCode,unitCode,collectedVolumeMl:volume?Number(volume):undefined,notes:notes||undefined});
   setMode('');onNotice('Donation collected and unit quarantined: '+(result.unitCode||unitCode)+'. Continue with laboratory sample registration in the Laboratory workspace tab.');await onRefresh();
  }catch(err){onError(err.message);}finally{setSaving(false);}
 }
 if(row.status==='PENDING')return <button className="secondary-button" disabled={busy} onClick={async()=>{try{await call('/appointments/'+row.publicId+'/status',ctx,'PATCH',{status:'CONFIRMED'});onNotice('Appointment confirmed. The donor can be checked in on arrival.');await onRefresh();}catch(e){onError(e.message);}}}>Confirm</button>;
 if(row.status==='CONFIRMED')return <button className="secondary-button" disabled={busy} onClick={async()=>{try{await call('/appointments/'+row.publicId+'/status',ctx,'PATCH',{status:'CHECKED_IN'});onNotice('Donor checked in. The next step is medical eligibility assessment.');await onRefresh();}catch(e){onError(e.message);}}}>Check in</button>;
 if(row.status==='CHECKED_IN'&&!mode)return <button className="primary-button" disabled={busy} onClick={()=>setMode('assessment')}>Record eligibility assessment</button>;
 if(row.status==='CHECKED_IN'&&mode==='assessment')return <form className="inline-workflow-form" onSubmit={submitAssessment}>
  <b>Medical officer assessment</b>
  <label className="field"><span>Assessment outcome</span><select value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="ELIGIBLE">Eligible</option><option value="TEMPORARILY_DEFERRED">Temporarily deferred</option><option value="PERMANENTLY_DEFERRED">Permanently deferred</option><option value="INCOMPLETE">Incomplete</option></select></label>
  <label className="field"><span>Approved protocol / policy version</span><input required value={protocolVersion} onChange={e=>setProtocolVersion(e.target.value)} maxLength="40"/></label>
  <label className="field"><span>Reason code (if applicable)</span><input value={reasonCode} onChange={e=>setReasonCode(e.target.value)} maxLength="60"/></label>
  <label className="field"><span>Notes</span><textarea value={assessmentNotes} onChange={e=>setAssessmentNotes(e.target.value)} maxLength="2000"/></label>
  <div className="form-actions"><button className="primary-button" disabled={saving||busy}>{saving?'Saving…':'Save assessment'}</button><button type="button" className="secondary-button" onClick={()=>setMode('')}>Cancel</button></div>
 </form>;
 if(row.status==='CHECKED_IN'&&mode==='collection')return <form className="inline-workflow-form" onSubmit={submitCollection}>
  <b>Collection record</b>
  <p className="muted">Only proceed after the authorized medical eligibility decision and approved collection procedure.</p>
  <label className="field"><span>Donation code</span><input required value={donationCode} onChange={e=>setDonationCode(e.target.value)} minLength="3" maxLength="60"/></label>
  <label className="field"><span>Blood unit code</span><input required value={unitCode} onChange={e=>setUnitCode(e.target.value)} minLength="3" maxLength="80"/></label>
  <label className="field"><span>Collected volume (mL)</span><input type="number" min="1" max="2000" value={volume} onChange={e=>setVolume(e.target.value)}/></label>
  <label className="field"><span>Collection notes</span><textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength="2000"/></label>
  <div className="form-actions"><button className="primary-button" disabled={saving||busy}>{saving?'Saving…':'Record collection'}</button><button type="button" className="secondary-button" onClick={()=>setMode('')}>Cancel</button></div>
 </form>;
 if(row.status==='COMPLETED')return <span className="muted">Collected · see Laboratory</span>;
 return <span className="muted">No action for this status</span>;
}

function LaboratoryWorkspace({ctx,onError,onNotice,onRefresh}){
 const [samples,setSamples]=useState([]),[units,setUnits]=useState([]),[catalog,setCatalog]=useState([]),[runs,setRuns]=useState({});
 const [catalogueEntries,setCatalogueEntries]=useState([]),[catalogueOpen,setCatalogueOpen]=useState(false),[catalogueBusy,setCatalogueBusy]=useState(false),[editingTestCode,setEditingTestCode]=useState('');
 const [draft,setDraft]=useState({testCode:'',name:'',description:'',isRequired:false,activeFrom:new Date().toISOString().slice(0,10),activeTo:'',protocolVersion:''});
 const [approvalRefs,setApprovalRefs]=useState({});
 const [unitPublicId,setUnitPublicId]=useState(''),[sampleCode,setSampleCode]=useState('');
 const [selected,setSelected]=useState(''),[testCode,setTestCode]=useState(''),[runReference,setRunReference]=useState(''),[resultCode,setResultCode]=useState(''),[resultSummary,setResultSummary]=useState(''),[instrumentReference,setInstrumentReference]=useState('');
 const [reviewNotes,setReviewNotes]=useState(''),[busy,setBusy]=useState(false);
 const reload=useCallback(async()=>{
  if(!ctx.org||!ctx.branch)return;
  setBusy(true);onError('');
  try{
   const canOperate=ctx.permissions.includes('laboratory.sample.manage');
   const [a,b,c,d]=await Promise.all([canOperate?call('/operations/laboratory/samples',ctx):Promise.resolve([]),canOperate?call('/operations/laboratory/eligible-units',ctx):Promise.resolve([]),canOperate?call('/operations/laboratory/test-catalog',ctx):Promise.resolve([]),ctx.permissions.includes('laboratory.catalog.manage')?call('/operations/laboratory/catalogue',ctx):Promise.resolve([])]);
   setSamples(Array.isArray(a)?a:[]);setUnits(Array.isArray(b)?b:[]);setCatalog(Array.isArray(c)?c:[]);setCatalogueEntries(Array.isArray(d)?d:[]);
   const detail=await Promise.all((Array.isArray(a)?a:[]).map(async s=>[s.publicId,await call('/operations/laboratory/samples/'+s.publicId+'/tests',ctx)]));
   setRuns(Object.fromEntries(detail));
  }catch(e){onError(e.message);}finally{setBusy(false);}
 },[ctx.token,ctx.org,ctx.branch]);
 useEffect(()=>{reload();},[reload]);
 async function createCatalogueDraft(e){
  e.preventDefault();setCatalogueBusy(true);onError('');
  try{const payload={...draft,activeTo:draft.activeTo||undefined};if(editingTestCode)await call('/operations/laboratory/catalogue/'+encodeURIComponent(editingTestCode),ctx,'PATCH',payload);else await call('/operations/laboratory/catalogue',ctx,'POST',payload);setEditingTestCode('');setDraft({testCode:'',name:'',description:'',isRequired:false,activeFrom:new Date().toISOString().slice(0,10),activeTo:'',protocolVersion:''});onNotice(editingTestCode?'Catalogue draft updated.':'Catalogue draft created. Submit it for independent clinical approval before it can be used for real laboratory work.');await reload();}
  catch(e){onError(e.message);}finally{setCatalogueBusy(false);}
 }
 async function catalogueAction(testCode,action,body){
  setCatalogueBusy(true);onError('');
  try{await call('/operations/laboratory/catalogue/'+encodeURIComponent(testCode)+'/'+action,ctx,'POST',body||{});onNotice(action==='submit'?'Catalogue entry submitted for approval.':action==='approve'?(ctx.demoSuperUserMode?'Catalogue entry approved and activated in DEMO mode — not clinical approval.':'Catalogue entry approved and activated.'):'Catalogue entry retired.');await reload();}
  catch(e){onError(e.message);}finally{setCatalogueBusy(false);}
 }
 async function createSample(e){e.preventDefault();setBusy(true);onError('');try{await call('/operations/laboratory/samples',ctx,'POST',{unitPublicId,sampleCode});setUnitPublicId('');setSampleCode('');onNotice('Laboratory sample registered.');await reload();await onRefresh();}catch(e){onError(e.message);}finally{setBusy(false);}}
 async function recordTest(e){e.preventDefault();setBusy(true);onError('');try{await call('/operations/laboratory/samples/'+selected+'/tests',ctx,'POST',{testCode,runReference,resultCode,resultSummary:resultSummary||undefined,instrumentReference:instrumentReference||undefined});setRunReference('');setResultCode('');setResultSummary('');setInstrumentReference('');onNotice('Test result recorded and submitted for independent review.');await reload();}catch(e){onError(e.message);}finally{setBusy(false);}}
 async function review(run,accepted){setBusy(true);onError('');try{await call('/operations/laboratory/test-runs/'+run+'/review',ctx,'POST',{accepted,notes:reviewNotes||undefined});setReviewNotes('');onNotice(ctx.demoSuperUserMode?(accepted?'Laboratory result accepted — DEMO SUPER USER APPROVAL, NOT CLINICAL.':'Laboratory result rejected — DEMO MODE.'):(accepted?'Laboratory result accepted.':'Laboratory result rejected.'));await reload();}catch(e){onError(e.message);}finally{setBusy(false);}}
 return <div className="laboratory-workspace">
  {ctx.permissions.includes('laboratory.catalog.manage')&&<section className="panel">
   <div className="panel-heading"><div><h3>Laboratory test catalogue</h3><p className="muted">Manage this blood bank's real test definitions. New entries remain drafts until approved. {ctx.demoSuperUserMode?'Demo Super User can approve in DEMO mode for this walkthrough.':'Production approval requires an independent authorized Medical Officer.'}</p></div><button type="button" className="secondary-button" onClick={()=>setCatalogueOpen(v=>!v)}>{catalogueOpen?'Close':editingTestCode?'Edit catalogue draft':'Add catalogue draft'}</button></div>
   <div className="table-wrap"><table><thead><tr><th>Test</th><th>Protocol</th><th>Type</th><th>Status</th><th>Approval</th><th>Action</th></tr></thead><tbody>
    {catalogueEntries.length===0?<tr><td colSpan="6">No real catalogue entries yet. Add a draft using your laboratory's approved documentation.</td></tr>:catalogueEntries.map(x=><tr key={x.testCode}><td><b>{x.testCode}</b><br/>{x.name}</td><td>{x.protocolVersion}</td><td>{x.catalogueKind}</td><td>{x.status}</td><td>{x.approvedBy||'—'}<br/>{x.approvalReference||''}{x.approvalMode==='DEMO'&&<><br/><b>DEMO APPROVAL — NOT CLINICAL</b></>}</td><td>{x.status==='DRAFT'?<><button type="button" className="secondary-button" disabled={catalogueBusy} onClick={()=>{setDraft({testCode:x.testCode,name:x.name,description:x.description||'',isRequired:!!x.isRequired,activeFrom:String(x.activeFrom).slice(0,10),activeTo:x.activeTo?String(x.activeTo).slice(0,10):'',protocolVersion:x.protocolVersion});setEditingTestCode(x.testCode);setCatalogueOpen(true);}}>Edit</button><button type="button" className="secondary-button" disabled={catalogueBusy} onClick={()=>catalogueAction(x.testCode,'submit')}>Submit</button></>:x.status==='SUBMITTED'?(ctx.permissions.includes('laboratory.catalog.approve')?<><input aria-label={'Approval reference for '+x.testCode} placeholder="Clinical approval reference" value={approvalRefs[x.testCode]||''} onChange={e=>setApprovalRefs(v=>({...v,[x.testCode]:e.target.value}))}/><button type="button" className="secondary-button" disabled={catalogueBusy||!(approvalRefs[x.testCode]||'').trim()} onClick={()=>catalogueAction(x.testCode,'approve',{approvalReference:approvalRefs[x.testCode]})}>Approve</button></>:<span>Awaiting independent medical officer</span>):x.status==='ACTIVE'?(ctx.permissions.includes('laboratory.catalog.approve')?<button type="button" className="secondary-button" disabled={catalogueBusy} onClick={()=>catalogueAction(x.testCode,'retire')}>Retire</button>:<span>Active</span>):<span>—</span>}</td></tr>)}
   </tbody></table></div>
   {catalogueOpen&&<form className="profile-grid" onSubmit={createCatalogueDraft}>
    <p className="muted" style={{gridColumn:'1/-1'}}>Enter the exact test code, name, protocol version and effective dates from your laboratory's approved SOP. Do not invent clinical test definitions or result interpretations.</p>
    <label className="field"><span>Test code</span><input required maxLength="50" value={draft.testCode} onChange={e=>setDraft(v=>({...v,testCode:e.target.value.toUpperCase()}))} placeholder="Your approved local code"/></label>
    <label className="field"><span>Test name</span><input required maxLength="120" value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))}/></label>
    <label className="field"><span>Protocol version</span><input required maxLength="40" value={draft.protocolVersion} onChange={e=>setDraft(v=>({...v,protocolVersion:e.target.value}))} placeholder="Version from approved SOP"/></label>
    <label className="field"><span>Effective from</span><input type="date" required value={draft.activeFrom} onChange={e=>setDraft(v=>({...v,activeFrom:e.target.value}))}/></label>
    <label className="field"><span>Effective to (optional)</span><input type="date" value={draft.activeTo} onChange={e=>setDraft(v=>({...v,activeTo:e.target.value}))}/></label>
    <label className="field"><span>Description / scope</span><textarea maxLength="1000" value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))}/></label>
    <label className="field"><span><input type="checkbox" checked={draft.isRequired} onChange={e=>setDraft(v=>({...v,isRequired:e.target.checked}))}/> Required by local approved policy</span></label>
    <div className="form-actions"><button className="primary-button" disabled={catalogueBusy}>{catalogueBusy?'Saving…':editingTestCode?'Update draft':'Save draft'}</button></div>
   </form>}
   <p className="muted">Approval is separately audited. {ctx.demoSuperUserMode?'Demo mode permits same-user Super User approval and records it as DEMO.':'The catalogue author cannot approve their own entry; an independent authorized reviewer is required.'} Simulated entries are never eligible for clinical component processing.</p>
  </section>}
  {ctx.permissions.includes('laboratory.sample.manage')&&<>
  {ctx.permissions.includes('laboratory.result.record')&&<section className="panel"><div className="panel-heading"><div><h3>Register collected unit</h3><p className="muted">Only quarantined units awaiting testing at this branch are selectable.</p></div><span className="count-pill">{units.length} awaiting</span></div>
   <form className="profile-grid" onSubmit={createSample}>
    <label className="field"><span>Collected blood unit</span><select required value={unitPublicId} onChange={e=>setUnitPublicId(e.target.value)}><option value="">Select a collected unit</option>{units.map(u=><option key={u.publicId} value={u.publicId}>{u.unitCode} · {u.donorName||'Donor'} · {u.status}</option>)}</select></label>
    <label className="field"><span>Laboratory sample code</span><input required minLength="1" maxLength="80" value={sampleCode} onChange={e=>setSampleCode(e.target.value)} placeholder="Enter the physical sample label"/></label>
    <div className="form-actions"><button className="primary-button" disabled={busy||!unitPublicId||!sampleCode.trim()}>{busy?'Saving…':'Register sample'}</button></div>
   </form>
  </section>}
  <section className="panel"><div className="panel-heading"><div><h3>Laboratory samples</h3><p className="muted">Record tests from the active catalogue. Production: Medical Officer review is required. Development/test: an authorized Blood Bank Super User can review and accept for workflow testing, including with the same test login. Test-mode approvals are not production clinical approvals.</p></div><button className="secondary-button" onClick={reload} disabled={busy}>Refresh</button></div>
   {samples.length===0?<div className="empty-state">No laboratory samples registered. Select a collected unit above to register its sample.</div>:samples.map(s=><article className="lab-sample-card" key={s.publicId}>
    <div className="panel-heading"><div><b>{s.sampleCode}</b><p className="muted">Unit {s.unitCode||'—'} · {s.status}</p></div><span className="count-pill">{(runs[s.publicId]||[]).length} tests</span></div>
    {(runs[s.publicId]||[]).length>0?<div className="table-wrap"><table><thead><tr><th>Test</th><th>Result</th><th>Status</th><th>Review</th></tr></thead><tbody>{runs[s.publicId].map(r=><tr key={r.publicId}><td>{r.testCode}</td><td>{r.resultCode}</td><td>{r.status}</td><td>{r.reviewedBy?<><b>{r.reviewedByRoleCode==='BLOOD_BANK_SUPER_USER'?(r.reviewMode==='DEMO'?'SUPER USER APPROVED — DEMO MODE':'SUPER USER APPROVED'):'MEDICAL OFFICER REVIEWED'}</b><p className="muted">{r.reviewedByName||'Authorized reviewer'}</p>{r.reviewNotes&&<p>{r.reviewNotes}</p>}</>:<><p className="muted">{ctx.demoSuperUserMode?'Awaiting Demo Super User review (DEMO mode).':'Awaiting Medical Officer review.'}</p>{ctx.permissions.includes('laboratory.result.review')&&<><textarea aria-label="Review notes" placeholder="Review notes (optional)" value={reviewNotes} onChange={e=>setReviewNotes(e.target.value)}/><div className="form-actions"><button className="primary-button" disabled={busy} onClick={()=>review(r.publicId,true)}>Accept</button><button className="secondary-button" disabled={busy} onClick={()=>review(r.publicId,false)}>Reject</button></div></>}</>}</td></tr>)}</tbody></table></div>:<p className="muted">No test results recorded yet.</p>}
    {ctx.permissions.includes('laboratory.result.record')&&<form className="profile-grid lab-test-form" onSubmit={recordTest}>
     <label className="field"><span>Catalogue test</span><select required value={selected===s.publicId?testCode:''} onChange={e=>{setSelected(s.publicId);setTestCode(e.target.value);}}><option value="">Select an active catalogue entry</option>{catalog.map(t=><option key={t.testCode} value={t.testCode}>{t.testCode} · {t.name}{t.catalogueKind==='SIMULATED'?' (SIMULATED — NOT FOR CLINICAL USE)':''}{t.isRequired?' (required)':''}</option>)}</select></label>
     <label className="field"><span>Run reference</span><input required maxLength="80" value={selected===s.publicId?runReference:''} onChange={e=>{setSelected(s.publicId);setRunReference(e.target.value);}}/></label>
     <label className="field"><span>Result code (per approved SOP)</span><input required maxLength="40" value={selected===s.publicId?resultCode:''} onChange={e=>{setSelected(s.publicId);setResultCode(e.target.value);}}/></label>
     <label className="field"><span>Instrument reference (optional)</span><input maxLength="100" value={selected===s.publicId?instrumentReference:''} onChange={e=>{setSelected(s.publicId);setInstrumentReference(e.target.value);}}/></label>
     <label className="field"><span>Result summary (optional)</span><input maxLength="500" value={selected===s.publicId?resultSummary:''} onChange={e=>{setSelected(s.publicId);setResultSummary(e.target.value);}}/></label>
     <div className="form-actions"><button className="primary-button" disabled={busy||selected!==s.publicId||!testCode||!runReference.trim()||!resultCode.trim()}>Record test result</button></div>
    </form>}
   </article>)}
  </section>
  </>}
 </div>;
}


function ComponentWorkspace({ctx,onError,onNotice,onRefresh}){
 const [components,setComponents]=useState([]);
 const [units,setUnits]=useState([]);
 const [catalog,setCatalog]=useState([]);
 const [tests,setTests]=useState({});
 const [selected,setSelected]=useState('');
 const [unitPublicId,setUnitPublicId]=useState('');
 const [componentCode,setComponentCode]=useState('');
 const [componentTypeCode,setComponentTypeCode]=useState('RED_CELLS');
 const [volumeMl,setVolumeMl]=useState('450');
 const [expiresAt,setExpiresAt]=useState('');
 const [testCode,setTestCode]=useState('');
 const [resultCode,setResultCode]=useState('');
 const [protocolVersion,setProtocolVersion]=useState('');
 const [releaseReason,setReleaseReason]=useState('');
 const [releaseProtocol,setReleaseProtocol]=useState('');
 const [bloodGroup,setBloodGroup]=useState('');
 const [bloodGroupEvidence,setBloodGroupEvidence]=useState('');
 const [bloodGroupNotes,setBloodGroupNotes]=useState('');
 const [busy,setBusy]=useState(false);
 const canReadLab=ctx.permissions.includes('laboratory.sample.manage');
 const canProcess=ctx.permissions.includes('component.process');
 const canRecord=ctx.permissions.includes('laboratory.result.record');
 const canReview=ctx.permissions.includes('laboratory.result.review');
 const canRelease=ctx.permissions.includes('component.release.authorize');
 const reload=useCallback(async()=>{
  if(!ctx.org||!ctx.branch)return;
  setBusy(true);onError('');
  try{
   const [c,u,t]=await Promise.all([
    ctx.permissions.includes('inventory.read_scoped')?call('/operations/components',ctx):Promise.resolve([]),
    canProcess?call('/operations/components/processable-units',ctx):Promise.resolve([]),
    canReadLab?call('/operations/laboratory/test-catalog',ctx):Promise.resolve([])
   ]);
   const list=Array.isArray(c)?c:[],eligible=Array.isArray(u)?u:[],catalogue=Array.isArray(t)?t:[];
   setComponents(list);setUnits(eligible);setCatalog(catalogue);
   if(!selected&&list.length)setSelected(list[0].publicId);
   const detail=await Promise.all(list.map(async x=>[x.publicId,canReadLab?await call('/operations/components/'+x.publicId+'/tests',ctx):[]]));
   setTests(Object.fromEntries(detail));
  }catch(e){onError(e.message);}finally{setBusy(false);}
 },[ctx.token,ctx.org,ctx.branch,ctx.permissions.join('|'),canReadLab,selected]);
 useEffect(()=>{reload();},[reload]);
 async function processUnit(e){
  e.preventDefault();setBusy(true);onError('');
  try{
   const body={unitPublicId,componentCode:componentCode.trim(),componentTypeCode,volumeMl:volumeMl?Number(volumeMl):undefined,expiresAt:expiresAt?new Date(expiresAt).toISOString():undefined};
   const result=await call('/operations/components/process',ctx,'POST',body);
   setUnitPublicId('');setComponentCode('');setExpiresAt('');
   onNotice('Component created in QUARANTINED status: '+result.componentCode+'. Complete component-level testing and independent review before release.');
   setSelected(result.publicId);await reload();await onRefresh();
  }catch(e){onError(e.message);}finally{setBusy(false);}
 }
 async function recordTest(e){
  e.preventDefault();if(!selected)return;setBusy(true);onError('');
  try{
   await call('/operations/components/'+selected+'/tests',ctx,'POST',{testCode,resultCode,protocolVersion:protocolVersion||undefined});
   setTestCode('');setResultCode('');setProtocolVersion('');
   onNotice('Component test recorded and submitted for independent review.');await reload();
  }catch(e){onError(e.message);}finally{setBusy(false);}
 }
 async function reviewTest(resultPublicId,accepted){
  setBusy(true);onError('');
  try{await call('/operations/components/'+selected+'/tests/'+resultPublicId+'/review',ctx,'POST',{accepted});onNotice(ctx.demoSuperUserMode?(accepted?'Component test accepted — DEMO SUPER USER REVIEW, NOT CLINICAL.':'Component test rejected — DEMO MODE.'):(accepted?'Component test accepted.':'Component test rejected.'));await reload();}
  catch(e){onError(e.message);}finally{setBusy(false);}
 }
 async function verifyBloodGroup(e){
  e.preventDefault();if(!selected)return;setBusy(true);onError('');
  try{
   const result=await call('/operations/components/'+selected+'/blood-group/demo-verification',ctx,'POST',{bloodGroup,evidenceReference:bloodGroupEvidence.trim(),notes:bloodGroupNotes.trim()||undefined});
   setBloodGroup('');setBloodGroupEvidence('');setBloodGroupNotes('');
   onNotice('Blood group '+result.bloodGroup+' recorded as DEMO — NOT CLINICAL. It is not a clinical typing result or release authorization.');
   await reload();
  }catch(e){onError(e.message);}finally{setBusy(false);}
 }
 async function release(e){
  e.preventDefault();if(!selected)return;setBusy(true);onError('');
  try{
   await call('/operations/components/release',ctx,'POST',{componentPublicId:selected,reason:releaseReason.trim(),protocolVersion:releaseProtocol.trim()});
   setReleaseReason('');setReleaseProtocol('');
   onNotice((ctx.demoSuperUserMode?'DEMO MODE — release decision recorded; this is not clinical release authorization. ':'Release decision recorded. ')+'The component can proceed to inventory after it is placed in an active storage location.');
   await reload();await onRefresh();
  }catch(e){onError(e.message);}finally{setBusy(false);}
 }
 const current=components.find(x=>x.publicId===selected);
 const currentTests=tests[selected]||[];
 return <div className="component-workspace">
  <section className="panel">
   <div className="panel-heading"><div><h3>Component processing queue</h3><p className="muted">Completed and reviewed laboratory results are required. In Demo Super User mode, simulated results may enter this demo-only workflow and are always marked DEMO — NOT CLINICAL. Newly created components remain quarantined.</p></div><button className="secondary-button" onClick={reload} disabled={busy}>Refresh</button></div>
   <div className="metric-grid">
    <div className="metric-card"><span>Components</span><strong>{components.length}</strong><small>In this branch</small></div>
    <div className="metric-card"><span>Quarantined</span><strong>{components.filter(x=>x.status==='QUARANTINED').length}</strong><small>Awaiting component release</small></div>
    <div className="metric-card"><span>Released</span><strong>{components.filter(x=>x.status==='RELEASED').length}</strong><small>Eligible for inventory workflow</small></div>
   </div>
   {canProcess&&<form className="profile-grid" onSubmit={processUnit}>
    <h4 style={{gridColumn:'1/-1'}}>Create component from a cleared collected unit</h4>
    {!canReadLab&&<p className="muted" style={{gridColumn:'1/-1'}}>Laboratory sample access is also required to select and verify eligible collected units.</p>}
    <label className="field"><span>Cleared collected unit</span><select required value={unitPublicId} onChange={e=>setUnitPublicId(e.target.value)} disabled={!canReadLab}><option value="">Select a laboratory-cleared unit</option>{units.map(u=><option key={u.publicId} value={u.publicId}>{u.unitCode} · {u.donorName||'Donor'} · {u.status}</option>)}</select></label>
    <label className="field"><span>Component code</span><input required minLength="3" maxLength="80" value={componentCode} onChange={e=>setComponentCode(e.target.value)} placeholder="Unique physical component label"/></label>
    <label className="field"><span>Component type</span><select value={componentTypeCode} onChange={e=>setComponentTypeCode(e.target.value)}><option value="RED_CELLS">Red cells</option><option value="PLATELETS">Platelets</option><option value="PLASMA">Plasma</option><option value="WHOLE_BLOOD">Whole blood</option></select></label>
    <label className="field"><span>Volume (mL, optional)</span><input type="number" min="1" max="10000" value={volumeMl} onChange={e=>setVolumeMl(e.target.value)}/></label>
    <label className="field"><span>Expiry date/time (optional)</span><input type="datetime-local" value={expiresAt} onChange={e=>setExpiresAt(e.target.value)}/></label>
    <div className="form-actions"><button className="primary-button" disabled={busy||!canReadLab||!unitPublicId||!componentCode.trim()}>{busy?'Processing…':'Create quarantined component'}</button></div>
    {units.length===0&&canReadLab&&<p className="muted" style={{gridColumn:'1/-1'}}>No eligible units are currently listed. In Demo Super User mode, completed simulated workflow samples can enter the demo-only component workflow. Outside demo mode, independently reviewed non-simulated results are required.</p>}
   </form>}
  </section>
  <section className="panel">
   <div className="panel-heading"><div><h3>Components</h3><p className="muted">Select a component to inspect test results and permitted actions.</p></div><span className="count-pill">{components.length} records</span></div>
   {components.length===0?<div className="empty-state">No components have been processed for this branch.</div>:<div className="table-wrap"><table><thead><tr><th>Component</th><th>Type</th><th>Blood group</th><th>Blood-group record</th><th>Status</th><th>Expiry</th><th>Demo status</th><th>Release authorization</th><th>Details</th></tr></thead><tbody>{components.map(c=><tr key={c.publicId}><td><b>{c.componentCode}</b></td><td>{c.componentTypeCode}</td><td>{c.bloodGroup||'Not recorded'}</td><td>{c.bloodGroupVerificationMode==='DEMO'?<><b>DEMO — NOT CLINICAL</b><p className="muted">{c.bloodGroupVerifiedBy||'Demo Super User'} · {c.bloodGroupEvidenceReference}</p></>:c.bloodGroup?'Existing recorded group — source review required':'Awaiting entry'}</td><td>{c.status}</td><td>{c.expiresAt?new Date(c.expiresAt).toLocaleString():'—'}</td><td>{c.isDemo?<b>DEMO — NOT CLINICAL</b>:'Clinical workflow'}</td><td>{c.releasedBy?<><b>{c.releasedBy}</b><p className="muted">{c.releaseMode==='DEMO'?'DEMO — NOT CLINICAL':'Authorized release'}</p></>:'—'}</td><td><button className="secondary-button" type="button" onClick={()=>setSelected(c.publicId)}>{selected===c.publicId?'Selected':'View workflow'}</button></td></tr>)}</tbody></table></div>}
  </section>
  {current&&<section className="panel">
   <div className="panel-heading"><div><p className="eyebrow">COMPONENT WORKFLOW</p><h3>{current.componentCode}</h3><p className="muted">{current.componentTypeCode} · {current.bloodGroup?(current.bloodGroupVerificationMode==='DEMO'?current.bloodGroup+' (DEMO — NOT CLINICAL)':current.bloodGroup):'Blood group not recorded'} · {current.status}</p></div></div>
   {ctx.demoSuperUserMode&&current.status==='QUARANTINED'&&!current.bloodGroup&&current.bloodGroupVerificationMode!=='DEMO'&&canProcess&&<form className="profile-grid" onSubmit={verifyBloodGroup}>
    <h4 style={{gridColumn:'1/-1'}}>Demo blood-group entry (ABO/Rh)</h4>
    <p className="muted" style={{gridColumn:'1/-1'}}>For workflow demonstration only. Select the simulated result from the demo scenario and enter its reference. This does not verify a real donor or patient blood group and cannot support clinical issue.</p>
    <label className="field"><span>Simulated ABO/Rh result</span><select required value={bloodGroup} onChange={e=>setBloodGroup(e.target.value)}><option value="">Select simulated blood group</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
    <label className="field"><span>Demo result / evidence reference</span><input required minLength="3" maxLength="120" value={bloodGroupEvidence} onChange={e=>setBloodGroupEvidence(e.target.value)} placeholder="e.g. DEMO-ABO-RH-001"/></label>
    <label className="field"><span>Notes (optional)</span><input maxLength="500" value={bloodGroupNotes} onChange={e=>setBloodGroupNotes(e.target.value)} placeholder="Demo scenario notes"/></label>
    <div className="form-actions"><button className="primary-button" disabled={busy||!bloodGroup||bloodGroupEvidence.trim().length<3}>Record demo blood group</button></div>
   </form>}
   {current.bloodGroupVerificationMode==='DEMO'&&<div className="notice-card"><b>DEMO BLOOD-GROUP ENTRY — NOT CLINICAL</b><p>Recorded as {current.bloodGroup} by {current.bloodGroupVerifiedBy||'Demo Super User'} using reference {current.bloodGroupEvidenceReference||'—'}. This is simulated workflow data, not a laboratory-confirmed blood group.</p></div>}
   <h4>Component-level test results</h4>
   {currentTests.length===0?<p className="muted">No component tests recorded.</p>:<div className="table-wrap"><table><thead><tr><th>Test</th><th>Result</th><th>Protocol</th><th>Review</th><th>Action</th></tr></thead><tbody>{currentTests.map(t=><tr key={t.publicId}><td>{t.testCode}</td><td>{t.resultCode}</td><td>{t.protocolVersion}</td><td>{t.reviewedBy?<><b>{t.reviewDecision==='ACCEPT'?'ACCEPTED':'REJECTED'}</b><p className="muted">{t.reviewedByName||'Authorized reviewer'}</p>{t.reviewMode==='DEMO'&&<b>DEMO SUPER USER REVIEW — NOT CLINICAL</b>}</>:'AWAITING REVIEW'}</td><td>{!t.reviewedBy&&canReview?<div className="form-actions"><button type="button" className="primary-button" disabled={busy} onClick={()=>reviewTest(t.publicId,true)}>Accept</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>reviewTest(t.publicId,false)}>Reject</button></div>:t.reviewedBy?'Reviewed':'—'}</td></tr>)}</tbody></table></div>}
   {canRecord&&current.status==='QUARANTINED'&&<form className="profile-grid" onSubmit={recordTest}>
    <h4 style={{gridColumn:'1/-1'}}>Record component test</h4>
    <label className="field"><span>Approved active test</span><select required value={testCode} onChange={e=>setTestCode(e.target.value)}><option value="">Select test</option>{catalog.filter(t=>t.catalogueKind==='REAL').map(t=><option key={t.testCode} value={t.testCode}>{t.testCode} · {t.name}</option>)}</select></label>
    <label className="field"><span>Result code (per approved SOP)</span><input required maxLength="40" value={resultCode} onChange={e=>setResultCode(e.target.value)}/></label>
    <label className="field"><span>Protocol version (optional)</span><input maxLength="40" value={protocolVersion} onChange={e=>setProtocolVersion(e.target.value)} placeholder="Defaults to catalogue version"/></label>
    <div className="form-actions"><button className="primary-button" disabled={busy||!testCode||!resultCode.trim()}>Record component test</button></div>
    <p className="muted" style={{gridColumn:'1/-1'}}>{ctx.demoSuperUserMode?'Demo mode allows this Super User to review their own result; the action is marked DEMO and is not a clinical authorization.':'The result must be independently reviewed. The person who records it cannot review it.'}</p>
   </form>}
   {canRelease&&current.status==='QUARANTINED'&&<form className="profile-grid" onSubmit={release}>
    <h4 style={{gridColumn:'1/-1'}}>Release authorization</h4>
    <label className="field"><span>Release protocol version</span><input required maxLength="40" value={releaseProtocol} onChange={e=>setReleaseProtocol(e.target.value)} placeholder="Approved release policy version"/></label>
    <label className="field"><span>Decision reason / reference</span><input required maxLength="500" value={releaseReason} onChange={e=>setReleaseReason(e.target.value)} placeholder="Documented authorization reference"/></label>
    <div className="form-actions"><button className="primary-button" disabled={busy||!releaseProtocol.trim()||!releaseReason.trim()}>Authorize release</button></div>
    <p className="muted" style={{gridColumn:'1/-1'}}>Release requires an accepted result for every active required component test under this protocol. {ctx.demoSuperUserMode?'DEMO MODE: the Super User may record the review and release decision in this single-login demonstration. Same-user actions are audited as DEMO — NOT CLINICAL and cannot authorize clinical use.':'Production requires independent qualified review and a release decision by an authorized person who did not perform or review the component tests.'}</p>
   </form>}
  </section>}
  {!canProcess&&!canRecord&&!canReview&&!canRelease&&<p className="muted">Your assigned role does not include component processing, testing, review or release permissions.</p>}
  <div className="notice-card"><b>Clinical and inventory safeguards</b><p>BloodLink does not determine component suitability. Use approved local SOPs and authorized clinical decisions. A released component must still be placed in an active storage location before it can be reserved for a request.</p></div>
 </div>;
}


// Core ESLint does not count JSX tags as variable references; these are rendered below.
void [SelectField, DataTable, InventoryWorkspace, RequestAllocationWorkspace, IssueDispatchWorkspace, AppointmentSlotCreator, AppointmentActions, LaboratoryWorkspace, ComponentWorkspace, HospitalDeliveries, HospitalRequest];

function HospitalDeliveries({ctx,rows,busy,onRefresh,onError,onNotice}) {
 const [saving,setSaving]=useState(false),[receiver,setReceiver]=useState({}),[condition,setCondition]=useState({}),[notes,setNotes]=useState({});
 const canConfirm=ctx.permissions.includes('delivery.confirm');
 async function confirm(id) {
  const name=(receiver[id]||'').trim();
  if(!name){onError('Enter the receiving staff member name before confirming delivery.');return;}
  setSaving(true);onError('');
  try {
   const result=await call('/operations/dispatches/'+id+'/delivery',ctx,'POST',{receivedByName:name,conditionCode:condition[id]||'RECEIVED_IN_GOOD_CONDITION',notes:(notes[id]||'').trim()||undefined});
   onNotice('Delivery receipt recorded: '+result.status+'. '+(result.authorizationMode==='DEMO'?'DEMO — NOT CLINICAL.':''));
   await onRefresh();
  } catch(e){onError(e.message);} finally{setSaving(false);}
 }
 return <div className="stack">
  <div className="notice-card"><b>Hospital receiving and delivery confirmation</b><p>Only the receiving hospital can confirm receipt. Confirmation records the receiving person, condition and timestamp. A DEMO dispatch remains DEMO — NOT CLINICAL and must never be used for patient care.</p></div>
  {!canConfirm&&<p className="muted">Your hospital membership does not have delivery confirmation permission. Ask the hospital administrator to grant the receiving role.</p>}
  {rows.length===0?<div className="empty-state">No dispatches are available for this hospital.</div>:rows.map(d=><article className="panel" key={d.publicId}>
   <div className="panel-heading"><div><b>{d.dispatchNumber}</b><p className="muted">{d.requestNumber} · {d.status}</p></div><span className="count-pill">{d.authorizationMode==='DEMO'?'DEMO — NOT CLINICAL':d.authorizationMode||'—'}</span></div>
   <p className="muted">Fulfilling blood bank: {d.fulfillingBloodBank||'—'} · Carrier reference: {d.carrierReference||'—'}</p>
   {d.status==='DELIVERED'?<div><b>Received by:</b> {d.receivedByName||'—'} · {d.receivedAt?new Date(d.receivedAt).toLocaleString():'—'}<p className="muted">Condition: {d.conditionCode||'—'}{d.deliveryNotes?' · '+d.deliveryNotes:''}</p></div>:['DISPATCHED','IN_TRANSIT'].includes(d.status)&&canConfirm?<div className="profile-grid">
    <label className="field"><span>Received by (hospital staff)</span><input value={receiver[d.publicId]||''} maxLength="160" onChange={e=>setReceiver(v=>({...v,[d.publicId]:e.target.value}))} placeholder="Full name of receiving staff"/></label>
    <label className="field"><span>Delivery condition</span><select value={condition[d.publicId]||'RECEIVED_IN_GOOD_CONDITION'} onChange={e=>setCondition(v=>({...v,[d.publicId]:e.target.value}))}><option value="RECEIVED_IN_GOOD_CONDITION">Received in good condition</option><option value="DAMAGED">Damaged</option><option value="PARTIAL">Partial delivery</option></select></label>
    <label className="field" style={{gridColumn:'1/-1'}}><span>Receiving notes (optional)</span><input value={notes[d.publicId]||''} maxLength="1000" onChange={e=>setNotes(v=>({...v,[d.publicId]:e.target.value}))} placeholder="Delivery reference or observations"/></label>
    <div className="form-actions"><button className="primary-button" disabled={saving||busy||!(receiver[d.publicId]||'').trim()} onClick={()=>confirm(d.publicId)}>Confirm delivery received</button></div>
   </div>:<p className="muted">{d.status==='PREPARED'?'The blood bank has prepared this dispatch but has not marked it dispatched.':'Delivery confirmation is not available in this status.'}</p>}
  </article>)}
 </div>;
}

function HospitalRequest({ctx,branches,done,fail}){
 const [branch,setBranch]=useState(''),[urgency,setUrgency]=useState('ROUTINE'),[group,setGroup]=useState(''),[component,setComponent]=useState('RED_CELLS'),[units,setUnits]=useState(1),[patient,setPatient]=useState(''),[clinical,setClinical]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);try{const data=await call('/operations/requests',ctx,'POST',{channel:'HOSPITAL',fulfillingBranchPublicId:branch||undefined,urgency,patientReference:patient||undefined,clinicalContext:clinical||undefined,items:[{componentTypeCode:component,bloodGroup:group||undefined,requestedUnits:Number(units)}]});done('Hospital request submitted: '+data.requestNumber);}catch(e){fail(e.message);}finally{setBusy(false);}}
 return <div className="panel"><p className="eyebrow">NEW HOSPITAL REQUEST</p><h2>Request blood components</h2><p className="muted">Your hospital is selected from your active membership. No organization ID entry is required.</p><form className="profile-grid" onSubmit={submit}>
 <SelectField label="Preferred blood bank"><select value={branch} onChange={e=>setBranch(e.target.value)}><option value="">No preference — route for review</option>{branches.map(b=><option key={b.branchPublicId} value={b.branchPublicId}>{b.organizationName} · {b.branchName} — {b.city}</option>)}</select></SelectField>
 <SelectField label="Urgency"><select value={urgency} onChange={e=>setUrgency(e.target.value)}><option>ROUTINE</option><option>URGENT</option><option>EMERGENCY</option></select></SelectField>
 <SelectField label="Component"><select value={component} onChange={e=>setComponent(e.target.value)}><option value="RED_CELLS">Red cell component</option><option value="PLATELETS">Platelet component</option><option value="PLASMA">Plasma component</option><option value="WHOLE_BLOOD">Whole blood (if configured)</option></select></SelectField>
 <SelectField label="Blood group, if known"><select value={group} onChange={e=>setGroup(e.target.value)}><option value="">Not specified</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(x=><option key={x}>{x}</option>)}</select></SelectField>
 <SelectField label="Units"><input type="number" min="1" max="50" value={units} onChange={e=>setUnits(e.target.value)}/></SelectField>
 <SelectField label="Patient reference"><input value={patient} maxLength="100" onChange={e=>setPatient(e.target.value)} placeholder="Use a local non-identifying reference"/></SelectField>
 <div className="field" style={{gridColumn:'1/-1'}}><span>Clinical context (non-diagnostic)</span><textarea rows="3" maxLength="500" value={clinical} onChange={e=>setClinical(e.target.value)}/></div>
 <div className="form-actions"><button className="primary-button" disabled={busy||!ctx.org}>{busy?'Submitting…':'Submit hospital request'}</button></div></form></div>;
}
