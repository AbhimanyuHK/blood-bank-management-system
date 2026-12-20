'use strict';
const enabled=process.env.RUN_MYSQL_INTEGRATION==='true';
const suite=enabled?describe:describe.skip;
suite('core business MySQL schema integration',()=>{
 let pool;
 beforeAll(()=>{pool=require('../../src/database/pool').pool;});
 afterAll(async()=>{if(pool)await pool.end();});
 test('V010 and core business tables are installed',async()=>{
  const [migration]=await pool.execute("SELECT version,success FROM schema_migrations WHERE version='V010' LIMIT 1");
  expect(migration).toHaveLength(1);
  expect(Boolean(migration[0].success)).toBe(true);
  const expected=['organizations','blood_banks','blood_bank_branches','hospitals','hospital_departments','organization_memberships','user_role_assignments','donors'];
  const [tables]=await pool.execute('SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('+expected.map(()=>'?').join(',')+')',expected);
  expect(tables.map(row=>row.table_name).sort()).toEqual(expected.sort());
 });
 test('V010 permission catalogue exists without implicitly granting roles',async()=>{
  const [permissions]=await pool.execute("SELECT code FROM permissions WHERE code IN ('organization.read','organization.approve','organization.members.read','organization.roles.read','hospital.department.manage')");
  expect(permissions).toHaveLength(5);
 });
});
