'use strict';
const enabled=process.env.RUN_MYSQL_INTEGRATION==='true';
const suite=enabled?describe:describe.skip;
const request=require('supertest');
const {app}=require('../../src/app');
suite('core business MySQL schema integration',()=>{
 let pool;
 beforeAll(()=>{pool=require('../../src/database/pool').pool;});
 afterAll(async()=>{if(pool)await pool.end();});
 test('HTTP readiness endpoint reaches the configured MySQL database',async()=>{
  const response=await request(app).get('/health/ready');
  expect(response.status).toBe(200);
  expect(response.body.data.database).toBe('connected');
 });
 test('V010 and V011 and core business tables are installed',async()=>{
  const [migrations]=await pool.execute("SELECT version,success FROM schema_migrations WHERE version IN ('V010','V011') ORDER BY version");
  expect(migrations.map(row=>row.version)).toEqual(['V010','V011']);
  expect(migrations.every(row=>Boolean(row.success))).toBe(true);
  const expected=['organizations','blood_banks','blood_bank_branches','hospitals','hospital_departments','organization_memberships','user_role_assignments','donors'];
  const [tables]=await pool.execute('SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('+expected.map(()=>'?').join(',')+')',expected);
  expect(tables.map(row=>row.table_name).sort()).toEqual(expected.sort());
 });
 test('V010 permission catalogue exists without implicitly granting roles',async()=>{
  const [permissions]=await pool.execute("SELECT code FROM permissions WHERE code IN ('organization.read','organization.approve','organization.members.read','organization.roles.read','hospital.department.manage')");
  expect(permissions).toHaveLength(5);
 });
 test('V012 and V013 review metadata and public identifiers exist',async()=>{
  const [migrations]=await pool.execute("SELECT version FROM schema_migrations WHERE version IN ('V012','V013','V014','V015') AND success=TRUE ORDER BY version");
  expect(migrations.map(row=>row.version)).toEqual(['V012','V013','V014','V015']);
  const [clinicalPermission]=await pool.execute("SELECT code FROM permissions WHERE code='request.allocation.review'");
  expect(clinicalPermission).toHaveLength(1);
  const [columns]=await pool.execute(
   "SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND ((table_name='lab_test_runs' AND column_name IN ('public_id','reviewed_by_user_id','reviewed_at')) OR (table_name='component_test_results' AND column_name IN ('public_id','review_decision')) OR (table_name='inventory_locations' AND column_name='public_id') OR (table_name='request_reviews' AND column_name='request_item_id'))"
  );
  const actual=columns.map(row=>row.table_name+'.'+row.column_name);
  expect(actual).toEqual(expect.arrayContaining(['lab_test_runs.public_id','lab_test_runs.reviewed_by_user_id','lab_test_runs.reviewed_at','component_test_results.public_id','component_test_results.review_decision','inventory_locations.public_id','request_reviews.request_item_id']));
 });
});
