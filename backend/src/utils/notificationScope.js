// Shared by every inbox operation and dashboard counts. A legacy notification
// with an explicit user but no unit must not become a broadcast to other units.
// A row with neither user nor unit is an intentional role-wide notification.
export const notificationScopeSql = `(user_id = ? OR (role_target = ? AND ((unit_id IS NOT NULL AND unit_id = ?) OR (unit_id IS NULL AND user_id IS NULL))))`;
export const notificationScopeParams = (user) => [user.id, user.role, user.unit_id ?? null];
