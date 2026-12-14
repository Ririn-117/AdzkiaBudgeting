


export const notificationScopeSql = `(user_id = ? OR (role_target = ? AND ((unit_id IS NOT NULL AND unit_id = ?) OR (unit_id IS NULL AND user_id IS NULL))))`;
export const notificationScopeParams = (user) => [user.id, user.role, user.unit_id ?? null];
