'use strict';

const { pool } = require('../database/pool');
const { HttpError } = require('../utils/http-error');

function requirePermission(permissionCode) {
  return async (req, res, next) => {
    try {
      const organizationPublicId = req.get('x-organization-id') || null;
      const [rows] = await pool.execute(
        `SELECT 1
           FROM user_role_assignments ura
           JOIN roles r ON r.id = ura.role_id AND r.is_active = TRUE
           JOIN role_permissions rp ON rp.role_id = r.id
           JOIN permissions p ON p.id = rp.permission_id
           LEFT JOIN organizations o ON o.id = ura.organization_id
           LEFT JOIN organization_memberships om
             ON om.organization_id = ura.organization_id
            AND om.user_id = ura.user_id
            AND om.membership_status = 'ACTIVE'
          WHERE ura.user_id = ?
            AND ura.revoked_at IS NULL
            AND p.code = ?
            AND (
              (r.scope_type = 'PLATFORM' AND ura.organization_id IS NULL)
              OR
              (r.scope_type = 'ORGANIZATION'
               AND ? IS NOT NULL
               AND o.public_id = ?
               AND om.id IS NOT NULL)
            )
          LIMIT 1`,
        [req.auth.userId, permissionCode, organizationPublicId, organizationPublicId]
      );
      if (!rows.length) throw new HttpError(403, 'PERMISSION_DENIED', 'You do not have permission for this operation in the selected organization.');
      req.auth.organizationPublicId = organizationPublicId;
      next();
    } catch (error) { next(error); }
  };
}

module.exports = { requirePermission };
