// Identity is sourced exclusively from the authenticated account.
const clean = value => typeof value === 'string' ? value.trim() : '';

export function unitIdentity(user) {
  const name = clean(user?.name) || 'Pengguna';
  const unitName = clean(user?.unit_name) || 'Unit belum terhubung';
  const faculty = clean(user?.parent_faculty);
  const code = clean(user?.unit_code);
  const short = /^Program Studi\s+.*\(([A-Z0-9]+)\)$/.exec(unitName);
  return {
    name, unitName, faculty, code,
    unitLabel: short ? `Prodi ${short[1]}` : unitName,
    unitMeta: code ? code.replace(/^(prodi|unit)-/i, '').toUpperCase() : unitName,
    position: clean(user?.rank) || 'Pengusul RKAT',
    initial: name[0].toUpperCase(),
  };
}
