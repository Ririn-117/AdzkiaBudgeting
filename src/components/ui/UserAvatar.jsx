import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * Avatar pengguna yang sedang login.
 * Menampilkan foto profil (user.photo_url) bila ada; jika tidak ada atau gagal dimuat,
 * menampilkan `children` (inisial / ikon) sebagai cadangan.
 */
export default function UserAvatar({ className = 'avatar', style, children }) {
  const { user } = useAuth();
  const src = user?.photo_url;
  const [failedSrc, setFailedSrc] = useState(null);
  const showImg = Boolean(src) && failedSrc !== src;

  return (
    <div className={`${className}${showImg ? ' has-photo' : ''}`} style={style}>
      {showImg ? (
        <img src={src} alt="Foto profil" onError={() => setFailedSrc(src)} />
      ) : (
        children
      )}
    </div>
  );
}
