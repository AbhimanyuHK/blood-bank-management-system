'use strict';
const {spawnSync}=require('node:child_process');
process.env.RUN_MYSQL_INTEGRATION='true';
const result=spawnSync(process.execPath,['node_modules/jest/bin/jest.js','--runInBand','backend/tests/integration/core-business.mysql.test.js'],{stdio:'inherit',env:process.env});
if(result.error)throw result.error;
process.exitCode=result.status===null?1:result.status;
