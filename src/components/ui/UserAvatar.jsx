import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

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
