/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
export default function StatusBadge({ tone = 'gray', icon: Icon, dot = false, children }) {
  return (
    <span className={`u-badge u-badge-${tone}`}>
      {dot && <i className="u-badge-dot" />}
      {Icon && <Icon size={13} />}
      {children}
    </span>
  );
}
