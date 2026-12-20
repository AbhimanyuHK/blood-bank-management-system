'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const mysql=require('mysql2/promise');
const bcrypt=require('bcryptjs');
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
  const [v]=await c.execute("SELECT COUNT(*) n FROM schema_migrations WHERE version='V015' AND success=TRUE");
  if(Number(v[0].n)!==1) throw new Error('Apply schema migrations V001 through V015 before seeding.');
  await c.query('SET @demo_password_hash = ?', [hash]);
  await c.query(sql);
  console.log('Demo seed applied. 15 accounts, demo blood bank, branch, hospital, department and donor are ready.');
  console.log('Demo password: '+(env.DEMO_TEST_PASSWORD?'[configured in environment]':pass));
 }finally{await c.end();}
}
main().catch(e=>{console.error('Demo seed failed: '+e.message);process.exitCode=1;});
