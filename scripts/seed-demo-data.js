'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const mysql=require('mysql2/promise');
const bcrypt=require('bcryptjs');
async function seedAppointmentSlots(connection) {
 const [branchRows]=await connection.execute("SELECT b.id FROM blood_bank_branches b JOIN organizations o ON o.id=b.organization_id WHERE b.public_id='10000000-0000-4000-8000-000000000011' AND b.status='ACTIVE' AND o.status='ACTIVE' AND o.organization_type='BLOOD_BANK'");
 if(!branchRows[0]) throw new Error('Demo blood-bank branch was not found; cannot seed donor appointment slots.');
 const [actorRows]=await connection.execute("SELECT id FROM users WHERE email='donor.coordinator@bloodbank.test'");
 if(!actorRows[0]) throw new Error('Demo donor coordinator was not found; cannot seed donor appointment slots.');
 // Create three 30-minute appointment windows per day, 10:30–12:00 India time.
 // DATETIME values are stored in UTC; 05:00 UTC corresponds to 10:30 Asia/Kolkata.
 for(let day=1;day<=7;day++) for(let slot=0;slot<3;slot++) {
  const start=new Date(); start.setUTCHours(0,0,0,0); start.setUTCDate(start.getUTCDate()+day); start.setUTCHours(5,slot*30,0,0);
  const end=new Date(start.getTime()+30*60*1000);
  const fmt=d=>d.toISOString().slice(0,19).replace('T',' ');
  await connection.execute(
   "INSERT INTO donor_appointment_slots(public_id,branch_id,starts_at,ends_at,capacity,slot_status,created_by_user_id) " +
   "SELECT UUID(),b.id,?,?,4,'OPEN',u.id FROM blood_bank_branches b JOIN users u ON u.email='donor.coordinator@bloodbank.test' " +
   "WHERE b.public_id=? AND NOT EXISTS(SELECT 1 FROM donor_appointment_slots s WHERE s.branch_id=b.id AND s.starts_at=? AND s.ends_at=?)",
   [fmt(start),fmt(end),'10000000-0000-4000-8000-000000000011',fmt(start),fmt(end)]);
 }
}
async function main(){
 const env=process.env;
 if(!['development','test'].includes(env.APP_ENV)||env.NODE_ENV==='production'||env.DB_SEED_DEMO_DATA!=='true') throw new Error('Demo seed blocked. Set APP_ENV=development or test and DB_SEED_DEMO_DATA=true; never use production.');
 const host=env.DB_HOST||'localhost';
 const allow=env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL==='true';
 if(allow&&!['localhost','127.0.0.1','::1'].includes(host.toLowerCase())) throw new Error('Public key retrieval is allowed only for loopback MySQL.');
 const db={host,port:Number(env.DB_PORT||3306),user:env.DB_MIGRATION_USER||env.DB_USER,password:env.DB_MIGRATION_PASSWORD||env.DB_PASSWORD||'',database:env.DB_NAME||'blood_bank',connectTimeout:Number(env.DB_CONNECT_TIMEOUT||10000),multipleStatements:true,charset:'utf8mb4',allowPublicKeyRetrieval:allow};
 if(!db.user||db.database!=='blood_bank') throw new Error('Configure DB_MIGRATION_USER/DB_USER and DB_NAME=blood_bank.');
 const pass=env.DEMO_TEST_PASSWORD||'BloodBankDemo!2026';
 if(pass.length<12) throw new Error('DEMO_TEST_PASSWORD must be at least 12 characters.');
 const hash=await bcrypt.hash(pass,12), sql=await fs.readFile(path.join(__dirname,'..','database','seed','demo_data.sql'),'utf8');
 const c=await mysql.createConnection(db);
 try{
  const [v]=await c.execute("SELECT COUNT(*) n FROM schema_migrations WHERE version='V016' AND success=TRUE");
  if(Number(v[0].n)!==1) throw new Error('Apply schema migrations V001 through V016 before seeding.');
  await c.query('SET @demo_password_hash = ?', [hash]);
  await c.query(sql);
  await seedAppointmentSlots(c);
  console.log('Demo seed applied. 17 accounts (including blood-bank and hospital super users), demo blood bank, branch, hospital, department, donor and 21 future appointment slots are ready.');
  console.log('Demo password: '+(env.DEMO_TEST_PASSWORD?'[configured in environment]':pass));
 }finally{await c.end();}
}
main().catch(e=>{console.error('Demo seed failed: '+e.message);process.exitCode=1;});
