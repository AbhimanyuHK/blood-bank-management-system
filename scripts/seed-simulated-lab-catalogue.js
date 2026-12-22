'use strict';
const mysql=require('mysql2/promise');

async function main(){
 const env=process.env;
 if(!['development','test'].includes(env.APP_ENV)||env.NODE_ENV==='production'||env.DB_SEED_SIMULATED_LAB_CATALOGUE!=='true'){
  throw new Error('Blocked. Set APP_ENV=development (or test) and DB_SEED_SIMULATED_LAB_CATALOGUE=true. Production is never allowed.');
 }
 const host=env.DB_HOST||'localhost';
 const allow=env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL==='true';
 if(allow&&!['localhost','127.0.0.1','::1'].includes(host.toLowerCase())) throw new Error('Public key retrieval is allowed only for loopback MySQL.');
 const config={host,port:Number(env.DB_PORT||3306),user:env.DB_MIGRATION_USER||env.DB_USER,password:env.DB_MIGRATION_PASSWORD||env.DB_PASSWORD||'',database:env.DB_NAME||'blood_bank',connectTimeout:Number(env.DB_CONNECT_TIMEOUT||10000),charset:'utf8mb4',allowPublicKeyRetrieval:allow};
 if(!config.user||config.database!=='blood_bank') throw new Error('Configure DB credentials and DB_NAME=blood_bank.');
 const connection=await mysql.createConnection(config);
 try{
  const [version]=await connection.execute("SELECT COUNT(*) AS n FROM schema_migrations WHERE version='V017' AND success=TRUE");
  if(Number(version[0].n)!==1) throw new Error('Apply migrations through V017 before seeding simulated tests.');
  const tests=[
   ['SIM_WORKFLOW_A','SIMULATED workflow test A','Synthetic workflow record only. NOT FOR CLINICAL USE.',true],
   ['SIM_WORKFLOW_B','SIMULATED workflow test B','Synthetic workflow record only. NOT FOR CLINICAL USE.',false],
   ['SIM_WORKFLOW_C','SIMULATED workflow test C','Synthetic workflow record only. NOT FOR CLINICAL USE.',false]
  ];
  for(const [code,name,description,required] of tests){
   await connection.execute(
    "INSERT INTO lab_test_catalog (organization_id,test_code,name,description,is_required,active_from,active_to,status,protocol_version,catalogue_kind,created_by_user_id) SELECT NULL,?,?,?, ?,CURRENT_DATE(),NULL,'ACTIVE','SIMULATION-ONLY','SIMULATED',NULL WHERE NOT EXISTS (SELECT 1 FROM lab_test_catalog WHERE organization_id IS NULL AND test_code=? AND protocol_version='SIMULATION-ONLY')",
    [code,name,description,required,code]
   );
  }
  console.log('Added three synthetic catalogue entries for development/test workflow only. They are marked SIMULATED and NOT FOR CLINICAL USE.');
 }finally{await connection.end();}
}
main().catch(error=>{console.error('Simulated catalogue seed failed: '+error.message);process.exitCode=1;});
