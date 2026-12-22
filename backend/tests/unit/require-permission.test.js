'use strict';

jest.mock('../../src/database/pool', () => ({
  pool: { execute: jest.fn() }
}));
jest.mock('../../src/config/env', () => ({
  env: { demoSuperUserMode: false }
}));

const { pool } = require('../../src/database/pool');
const { env } = require('../../src/config/env');
const { requirePermission } = require('../../src/middleware/require-permission');

const ORGANIZATION_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = 42;

function makeRequest() {
  return {
    auth: { userId: USER_ID },
    get(name) {
      return {
        'x-organization-id': ORGANIZATION_ID,
        'x-branch-id': BRANCH_ID
      }[name.toLowerCase()] || null;
    }
  };
}

async function invoke(permission = 'issue.authorize') {
  const req = makeRequest();
  const next = jest.fn();
  await requirePermission(permission)(req, {}, next);
  return { req, next };
}

describe('branch-scoped permission enforcement', () => {
  beforeEach(() => {
    env.demoSuperUserMode = false;
    pool.execute.mockReset();
  });

  test('denies an authenticated user without the requested permission', async () => {
    pool.execute.mockResolvedValue([[], []]);

    const { next } = await invoke();

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: 'PERMISSION_DENIED'
    }));
    expect(pool.execute).toHaveBeenCalledTimes(1);
  });

  test('does not grant demo super-user access when demo mode is disabled', async () => {
    pool.execute.mockResolvedValue([[], []]);

    const { next } = await invoke();

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: 'PERMISSION_DENIED'
    }));
    expect(pool.execute).toHaveBeenCalledTimes(1);
  });

  test('denies demo super-user access when the organization role lookup fails', async () => {
    env.demoSuperUserMode = true;
    pool.execute.mockResolvedValueOnce([[], []]).mockResolvedValueOnce([[], []]);

    const { next } = await invoke();

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: 'PERMISSION_DENIED'
    }));
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });

  test('allows an active demo super user in the selected organization and branch', async () => {
    env.demoSuperUserMode = true;
    pool.execute.mockResolvedValueOnce([[], []]).mockResolvedValueOnce([[{ allowed: 1 }], []]);

    const { req, next } = await invoke();

    expect(next).toHaveBeenCalledWith();
    expect(req.auth.demoSuperUserMode).toBe(true);
    expect(req.auth.organizationPublicId).toBe(ORGANIZATION_ID);
    expect(req.auth.branchPublicId).toBe(BRANCH_ID);
    expect(pool.execute.mock.calls[1][0]).toContain("r.code='BLOOD_BANK_SUPER_USER'");
    expect(pool.execute.mock.calls[1][1]).toEqual([
      BRANCH_ID, USER_ID, ORGANIZATION_ID, BRANCH_ID, BRANCH_ID, false
    ]);
  });

  test('honors the organization-wide restriction for branch-scoped permissions', async () => {
    pool.execute.mockResolvedValue([[], []]);

    const req = makeRequest();
    const next = jest.fn();
    await requirePermission('issue.authorize', { organizationWide: true })(req, {}, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      status: 403,
      code: 'PERMISSION_DENIED'
    }));
    expect(pool.execute.mock.calls[0][1][7]).toBe(true);
  });
});
