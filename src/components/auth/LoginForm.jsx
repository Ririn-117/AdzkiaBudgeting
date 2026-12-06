/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, LogIn, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import PasswordInput from './PasswordInput';

export default function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!identifier.trim()) next.identifier = 'Email atau username wajib diisi.';
    if (!password) next.password = 'Kata sandi wajib diisi.';
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      await login({ identifier, password, remember });
      navigate('/pilih-peran', { replace: true });
    } catch (err) {
      setFormError(err.message || 'Login gagal. Silakan coba lagi.');
      setSubmitting(false);
    }
  };

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{formError}</span>
        </div>
      )}

      <div className="field">
        <label htmlFor="identifier">Email atau Username</label>
        <div className="input-wrap">
          <User size={18} className="input-icon" />
          <input
            id="identifier"
            type="text"
            autoComplete="username"
            placeholder="Masukkan email atau username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            disabled={submitting}
            className={`input has-icon ${errors.identifier ? 'input-error' : ''}`}
            aria-invalid={Boolean(errors.identifier)}
          />
        </div>
        {errors.identifier && <p className="field-error">{errors.identifier}</p>}
      </div>

      <div className="field">
        <label htmlFor="password">Kata Sandi</label>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          hasError={Boolean(errors.password)}
          aria-invalid={Boolean(errors.password)}
        />
        {errors.password && <p className="field-error">{errors.password}</p>}
      </div>

      <div className="form-row">
        <label className="remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            disabled={submitting}
          />
          <span>Ingat saya</span>
        </label>
        <Link to="/forgot-password" className="link-strong">
          Lupa kata sandi?
        </Link>
      </div>

      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 size={18} className="spin" /> Memproses...
          </>
        ) : (
          <>
            Masuk <LogIn size={18} />
          </>
        )}
      </button>

      <p className="switch-auth">
        Belum memiliki akun?{' '}
        <Link to="/register" className="link-strong">
          Buat Akun
        </Link>
      </p>
    </form>
  );
}
