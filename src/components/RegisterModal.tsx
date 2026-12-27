import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { CustomerProfile } from '../types/models';
import { loginCustomerWithEmailPassword, registerOrUpdateCustomer } from '../services/realtimeStore';
import { REGISTER_BONUS_POINTS, validateLogin, validateRegistration } from '../utils/orderMath';

interface RegisterModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (profile: CustomerProfile, mode: 'register' | 'login') => void;
}

export function RegisterModal({ open, onClose, onSuccess }: RegisterModalProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [password, setPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const found = validateRegistration({
      name,
      phone,
      email,
      city,
      password,
      requirePassword: true,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const res = await registerOrUpdateCustomer({
        name,
        phone,
        email,
        city,
        password,
      });
      if (!res.profile) {
        setErrors({ form: res.error || 'Register nahi ho saka. Dobara try karein.' });
        return;
      }
      setPassword('');
      onSuccess(res.profile, 'register');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const err = validateLogin(loginEmail, loginPassword);
    if (err) {
      setLoginError(err);
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginCustomerWithEmailPassword(loginEmail, loginPassword);
      if (!res.profile) {
        setLoginError(res.error || 'Email ya Password ghalat hai.');
        return;
      }
      setLoginPassword('');
      onSuccess(res.profile, 'login');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1715]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#E7E2DB] overflow-hidden animate-grill-pop max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-[#F1EDE7]">
          <div>
            <h2 id="register-modal-title" className="font-display text-2xl font-bold text-[#1A1715]">
              {mode === 'register' ? 'Ek Bar Register Karein' : 'Wapas Login Karein'}
            </h2>
            <p className="text-sm text-[#574F49] mt-1">
              {mode === 'register'
                ? 'Firebase account banayein — baad mein email aur password se login karein.'
                : 'Apna registered email aur password daal kar login karein.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Band karein"
            className="p-1.5 rounded-lg text-[#574F49] hover:text-[#1A1715] hover:bg-[#F5F2ED] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Register / Login Switch */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFECE6] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setLoginError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                mode === 'register' ? 'bg-white text-[#1A1715] shadow-xs' : 'text-[#574F49]'
              }`}
            >
              Naya Register
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrors({});
              }}
              className={`py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-white text-[#1A1715] shadow-xs' : 'text-[#574F49]'
              }`}
            >
              Login Karo
            </button>
          </div>
        </div>

        {mode === 'register' ? (
          <form onSubmit={handleRegister} className="p-6 space-y-3" noValidate>
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-[#1A1715] mb-1">
                Poora Name *
              </label>
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jaise: Waqar Ahmed"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
              {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-[#1A1715] mb-1">
                Mobile Number *
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Jaise: 0300-1234567"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
              {errors.phone && <p className="text-xs text-[#B91C1C] mt-1">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-[#1A1715] mb-1">
                Email Address *
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Jaise: waqar@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
              {errors.email && <p className="text-xs text-[#B91C1C] mt-1">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-[#1A1715] mb-1">
                Password * (kam az kam 6 characters)
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Apna password rakhein"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Password dikhayein ya chhupayein"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A6159] hover:text-[#1A1715] cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-[#B91C1C] mt-1">{errors.password}</p>}
            </div>

            <div>
              <label htmlFor="reg-city" className="block text-sm font-medium text-[#1A1715] mb-1">
                Sheher (City) *
              </label>
              <input
                id="reg-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Jaise: Karachi"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
              {errors.city && <p className="text-xs text-[#B91C1C] mt-1">{errors.city}</p>}
            </div>

            {errors.form && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] px-3 py-2 rounded-lg">
                {errors.form}
              </p>
            )}

            <div className="flex items-center gap-2 text-xs text-[#1B6B4A] pt-1">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Register karne par apko {REGISTER_BONUS_POINTS} welcome points milenge.</span>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#574F49] bg-[#F5F2ED] rounded-lg hover:bg-[#EAE4DC] cursor-pointer"
              >
                Band Karein
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#B45309] rounded-lg hover:bg-[#92400E] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Save ho raha...' : 'Save aur Register'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="p-6 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#1A1715] mb-1">
                Email Address *
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="email@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-[#1A1715] mb-1">
                Password *
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Apna password likhein"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Password dikhayein ya chhupayein"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A6159] hover:text-[#1A1715] cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] px-3 py-2 rounded-lg">
                {loginError}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#574F49] bg-[#F5F2ED] rounded-lg hover:bg-[#EAE4DC] cursor-pointer"
              >
                Band Karein
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#1A1715] rounded-lg hover:bg-[#322C27] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Check ho raha...' : 'Login Karein'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
