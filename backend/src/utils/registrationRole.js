import { ROLES } from '../config/constants.js';

const divisions = new Map([
  ['yayasan:akademik', 'Akademik'],
  ['yayasan:nonakademik', 'Non Akademik'],
  ['yayasan:internal', 'Internal'],
]);

export function resolveRegistrationRole(role) {
  const category = divisions.get(role);
  if (category) return {
    assignedRole: ROLES.YAYASAN,
    rank: `Yayasan - Bidang ${category}`,
    employmentStatus: 'Pengurus Yayasan Adzkia',
    yayasanCategory: category,
  };
  if (role === ROLES.YAYASAN) return { error: 'Pilih bidang Yayasan: Akademik, Non Akademik, atau Internal.' };
  const assignedRole = role || ROLES.UNIT_PRODI;
  if (assignedRole === ROLES.ADMINISTRATOR || !Object.values(ROLES).includes(assignedRole)) {
    return { error: 'Role yang diajukan tidak valid untuk pendaftaran mandiri.' };
  }
  return { assignedRole, rank: '', employmentStatus: '', yayasanCategory: null };
}

export const REGISTER_USER_SQL = `
  INSERT INTO users (username, email, password_hash, name, nidn, nip, \`rank\`, employment_status, role, unit_id, status, yayasan_category)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;
