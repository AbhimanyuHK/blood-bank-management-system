'use client';
import {useEffect,useState} from 'react';
import {useAuth} from '../../components/auth-provider';
const API=process.env.NEXT_PUBLIC_API_BASE_URL||'http://localhost:4000/api/v1';
export default function RequestsPage(){
 const {token,user,loading}=useAuth();const hospitals=(user?.organizations||[]).filter(o=>o.organizationType==='HOSPITAL');
 const [channel,setChannel]=useState('PUBLIC'),[hospital,setHospital]=useState(''),[branches,setBranches]=useState([]),[branch,setBranch]=useState('');
 const [urgency,setUrgency]=useState('ROUTINE'),[component,setComponent]=useState('RED_CELLS'),[group,setGroup]=useState(''),[units,setUnits]=useState(1),[patient,setPatient]=useState(''),[clinical,setClinical]=useState('');
 const [requests,setRequests]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 async function api(path,method='GET',body){const r=await fetch(API+path,{method,credentials:'include',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(channel==='HOSPITAL'&&hospital?{'X-Organization-Id':hospital}:{})},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.error?.message||'Request failed');return d?.data??d;}
 async function load(){if(!token)return;try{const d=await api(channel==='HOSPITAL'?'/operations/requests/hospital':'/operations/requests/me');setRequests(Array.isArray(d)?d:[]);}catch(e){setError(e.message);setRequests([]);}}
 useEffect(()=>{if(token){api('/appointments/branches').then(d=>setBranches(Array.isArray(d)?d:[])).catch(()=>{});}},[token]);
 useEffect(()=>{if(hospitals.length&&!hospital)setHospital(hospitals[0].publicId);},[hospitals,hospital]);
 useEffect(()=>{load();},[token,channel,hospital]);
 async function submit(e){e.preventDefault();setBusy(true);setError('');setNotice('');try{if(channel==='HOSPITAL'&&!hospital)throw new Error('Select an authorized hospital.');const result=await api('/operations/requests','POST',{channel,fulfillingBranchPublicId:branch||undefined,urgency,patientReference:patient||undefined,clinicalContext:clinical||undefined,items:[{componentTypeCode:component,bloodGroup:group||undefined,requestedUnits:Number(units)}]});setNotice('Request submitted: '+result.requestNumber);await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
 if(loading)return <main className="loading">Loading…</main>;
 if(!token)return <main className="auth-shell"><section className="auth-panel"><div className="auth-card"><h2>Sign in required</h2><a href="/">Sign in to continue →</a></div></section></main>;
 return <main className="main-area"><header className="topbar"><div><p className="eyebrow">BLOODLINK / RECIPIENT</p><h1>Blood request centre</h1></div><a href="/">Personal workspace</a></header><div className="content">
 <div className="welcome-card"><div><p className="eyebrow">RECIPIENT SERVICES</p><h2>Request blood, track progress.</h2><p>Submit a blood request and track its progress. Hospital requests are available only to authorized hospital members.</p></div><div className="welcome-symbol">✚</div></div>
 {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
 <div className="panel"><h2>New blood request</h2><form className="profile-grid" onSubmit={submit}>
 <label className="field"><span>Request type</span><select value={channel} onChange={e=>setChannel(e.target.value)}><option value="PUBLIC">Personal / public request</option>{hospitals.length > 0 && <option value="HOSPITAL">Hospital request</option>}</select></label>
 {channel==='HOSPITAL'&&<label className="field"><span>Hospital organization</span><select required value={hospital} onChange={e=>setHospital(e.target.value)}><option value="">Select your hospital</option>{hospitals.map(o=><option key={o.publicId} value={o.publicId}>{o.name}</option>)}</select></label>}
 <label className="field"><span>Preferred blood bank branch (optional)</span><select value={branch} onChange={e=>setBranch(e.target.value)}><option value="">No preference</option>{branches.map(b=><option key={b.branchPublicId} value={b.branchPublicId}>{b.organizationName} · {b.branchName} — {b.city}</option>)}</select></label>
 <label className="field"><span>Urgency</span><select value={urgency} onChange={e=>setUrgency(e.target.value)}><option>ROUTINE</option><option>URGENT</option><option>EMERGENCY</option></select></label>
 <label className="field"><span>Component</span><select value={component} onChange={e=>setComponent(e.target.value)}><option value="RED_CELLS">Red cell component</option><option value="PLATELETS">Platelet component</option><option value="PLASMA">Plasma component</option><option value="WHOLE_BLOOD">Whole blood (if configured)</option></select></label>
 <label className="field"><span>Blood group, if known</span><select value={group} onChange={e=>setGroup(e.target.value)}><option value="">Not specified</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="field"><span>Units</span><input type="number" min="1" max="50" value={units} onChange={e=>setUnits(e.target.value)}/></label>
 <label className="field"><span>Patient reference (avoid unnecessary identifiers)</span><input maxLength="100" value={patient} onChange={e=>setPatient(e.target.value)}/></label>
 <div className="field" style={{gridColumn:'1/-1'}}><span>Additional context (non-diagnostic)</span><textarea rows="3" maxLength="500" value={clinical} onChange={e=>setClinical(e.target.value)}/></div>
 <div className="form-actions"><button className="primary-button" disabled={busy||(channel==='HOSPITAL'&&!hospital)}>{busy?'Submitting…':'Submit request'}</button></div></form></div>
 <div className="panel"><div className="panel-heading"><div><p className="eyebrow">REQUEST TRACKING</p><h2>{channel==='HOSPITAL'?'Hospital requests':'Your public requests'}</h2></div><button className="secondary-button" onClick={load}>Refresh</button></div>
 {requests.length?<div className="table-wrap"><table><thead><tr><th>Request number</th><th>Urgency</th><th>Status</th><th>Submitted</th>{channel==='HOSPITAL'&&<th>Blood bank</th>}</tr></thead><tbody>{requests.map(r=><tr key={r.publicId}><td>{r.requestNumber}</td><td>{r.urgency}</td><td>{r.status}</td><td>{new Date(r.requestedAt).toLocaleString()}</td>{channel==='HOSPITAL'&&<td>{r.fulfillingBloodBank||'Awaiting assignment'}</td>}</tr>)}</tbody></table></div>:<div className="empty-state">No requests found for this account.</div>}</div>
 <div className="notice-card"><b>Important</b><p>Submitting a request does not guarantee stock or fulfilment. Clinical allocation and compatibility decisions are made by authorized professionals under approved policies. For an emergency, contact local emergency services or the nearest hospital directly.</p></div>
 </div></main>;
}
