import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle2, Eye, EyeOff, LogOut } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { BottomNav } from '../components/BottomNav';
import { TABLE_OPTIONS } from '../data/seedMenu';
import {
  getOrCreateCustomerId,
  getSavedProfile,
  getSavedTable,
  loginCustomerWithEmailPassword,
  logoutLocalCustomer,
  registerOrUpdateCustomer,
  subscribeCurrentCustomer,
  subscribeOrders,
} from '../services/realtimeStore';
import { CustomerProfile, Order } from '../types/models';
import {
  formatCurrency,
  REGISTER_BONUS_POINTS,
  validateLogin,
  validateRegistration,
} from '../utils/orderMath';

export function ProfilePage() {
  const [customerId, setCustomerId] = useState(() => getOrCreateCustomerId());
  const [profile, setProfile] = useState<CustomerProfile | null>(() => getSavedProfile());
  const [orders, setOrders] = useState<Order[]>([]);
  const [authTab, setAuthTab] = useState<'register' | 'login'>('register');

  const [name, setName] = useState(profile?.name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState(profile?.city || '');
  const [preferredTable, setPreferredTable] = useState(profile?.preferredTable || getSavedTable() || '');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loginError, setLoginError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeOrders(setOrders);
    const u2 = subscribeCurrentCustomer(customerId, (p) => {
      if (p) {
        setProfile(p);
        setCustomerId(p.id);
        setName(p.name);
        setPhone(p.phone);
        setEmail(p.email);
        setCity(p.city);
        setPreferredTable(p.preferredTable || getSavedTable() || '');
      }
    });
    return () => {
      u1();
      u2();
    };
  }, [customerId]);

  const myOrders = useMemo(
    () => orders.filter((o) => o.customerId === customerId || (profile && o.customerId === profile.id)),
    [orders, customerId, profile]
  );
  const activeCount = myOrders.filter((o) => o.status !== 'served').length;
  const totalSpent = myOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const found = validateRegistration({
      name,
      phone,
      email,
      city,
      password,
      requirePassword: !profile,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setSavedNotice(null);
    try {
      const res = await registerOrUpdateCustomer({
        id: profile?.id,
        name,
        phone,
        email,
        city,
        password: !profile ? password : undefined,
        preferredTable,
      });
      if (!res.profile) {
        setErrors({ form: res.error || 'Register nahi ho saka. Dobara koshish karein.' });
        return;
      }
      setProfile(res.profile);
      setCustomerId(res.profile.id);
      setPassword('');
      setSavedNotice(
        res.isNew
          ? `Register ho gaya aur Firebase mein save ho gaya! Apko ${REGISTER_BONUS_POINTS} points mile.`
          : 'Apki profile update aur Firebase mein save ho gayi.'
      );
    } finally {
      setSaving(false);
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

    setSaving(true);
    try {
      const res = await loginCustomerWithEmailPassword(loginEmail, loginPassword);
      if (!res.profile) {
        setLoginError(res.error || 'Email ya Password ghalat hai.');
        return;
      }
      setProfile(res.profile);
      setCustomerId(res.profile.id);
      setName(res.profile.name);
      setPhone(res.profile.phone);
      setEmail(res.profile.email);
      setCity(res.profile.city);
      setPreferredTable(res.profile.preferredTable || '');
      setLoginEmail('');
      setLoginPassword('');
      setSavedNotice(`Khush Aamdeed ${res.profile.name}! Apka account aur points wapas aa gaye.`);
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logoutLocalCustomer();
    setProfile(null);
    setCustomerId(getOrCreateCustomerId());
    setName('');
    setPhone('');
    setEmail('');
    setPassword('');
    setCity('');
    setPreferredTable('');
    setSavedNotice('Logout ho gaya. Dobara apne email aur password se login kar sakte hain.');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1715]">
      <TopBar activePage="profile" profile={profile} orderCount={activeCount} />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 pt-8 pb-24 space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#B45309]">Customer Account</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1715] mt-1">
              {profile ? profile.name : 'Register ya Login Karein'}
            </h1>
            <p className="text-sm text-[#574F49] mt-1.5">
              {profile
                ? 'Yahi name apke orders, bills aur Game Zone mein real-time show hoga.'
                : `Firebase mein email aur password se account banayein (+${REGISTER_BONUS_POINTS} points).`}
            </p>
          </div>
          {profile && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6CFC5] bg-white hover:border-[#B91C1C] hover:text-[#B91C1C] text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          )}
        </div>

        {/* Summary Metrics */}
        <section className="grid grid-cols-3 gap-4">
          <div className="bg-white border border-[#E7E2DB] rounded-2xl p-4">
            <p className="text-xs text-[#6A6159]">Orders</p>
            <p className="font-mono text-2xl font-bold text-[#1A1715] tabular-nums mt-1">
              {myOrders.length}
            </p>
          </div>
          <div className="bg-white border border-[#E7E2DB] rounded-2xl p-4">
            <p className="text-xs text-[#6A6159]">Kul Kharch</p>
            <p className="font-mono text-xl sm:text-2xl font-bold text-[#1A1715] tabular-nums mt-1">
              {formatCurrency(totalSpent)}
            </p>
          </div>
          <div className="bg-white border border-[#E7E2DB] rounded-2xl p-4">
            <p className="text-xs text-[#6A6159]">Points</p>
            <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums mt-1">
              {profile?.points ?? 0}
            </p>
          </div>
        </section>

        {savedNotice && (
          <div
            role="status"
            className="bg-[#E8F4EE] border border-[#BBDEC9] text-[#1B6B4A] px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* Register / Login Panel */}
        <section className="bg-white border border-[#E7E2DB] rounded-2xl p-6 sm:p-7 space-y-5">
          {!profile && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFECE6] rounded-lg max-w-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setLoginError(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  authTab === 'register' ? 'bg-white text-[#1A1715] shadow-xs' : 'text-[#574F49]'
                }`}
              >
                Naya Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setErrors({});
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  authTab === 'login' ? 'bg-white text-[#1A1715] shadow-xs' : 'text-[#574F49]'
                }`}
              >
                Login Karo
              </button>
            </div>
          )}

          {!profile && authTab === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <div>
                <label htmlFor="prof-login-email" className="block text-sm font-medium text-[#1A1715] mb-1">
                  Email Address *
                </label>
                <input
                  id="prof-login-email"
                  type="email"
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="email@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="prof-login-pass" className="block text-sm font-medium text-[#1A1715] mb-1">
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="prof-login-pass"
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
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 rounded-xl bg-[#1A1715] hover:bg-[#322C27] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {saving ? 'Login ho raha...' : 'Login Karein'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSave} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-name" className="block text-sm font-medium text-[#1A1715] mb-1">
                    Poora Name *
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Apna name likhein"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                  />
                  {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor="prof-phone" className="block text-sm font-medium text-[#1A1715] mb-1">
                    Mobile Number *
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                  />
                  {errors.phone && <p className="text-xs text-[#B91C1C] mt-1">{errors.phone}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-email" className="block text-sm font-medium text-[#1A1715] mb-1">
                    Email Address *
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    autoComplete="email"
                    disabled={Boolean(profile)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white disabled:opacity-70"
                  />
                  {errors.email && <p className="text-xs text-[#B91C1C] mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label htmlFor="prof-city" className="block text-sm font-medium text-[#1A1715] mb-1">
                    Sheher (City) *
                  </label>
                  <input
                    id="prof-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Jaise: Karachi"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                  />
                  {errors.city && <p className="text-xs text-[#B91C1C] mt-1">{errors.city}</p>}
                </div>
              </div>

              {!profile && (
                <div>
                  <label htmlFor="prof-password" className="block text-sm font-medium text-[#1A1715] mb-1">
                    Password * (kam az kam 6 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="prof-password"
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
              )}

              <div>
                <label htmlFor="prof-table" className="block text-sm font-medium text-[#1A1715] mb-1">
                  Default Table Name (Optional)
                </label>
                <input
                  id="prof-table"
                  list="prof-table-options"
                  type="text"
                  value={preferredTable}
                  onChange={(e) => setPreferredTable(e.target.value)}
                  placeholder="Jaise: Table 4"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#B45309] focus:bg-white"
                />
                <datalist id="prof-table-options">
                  {TABLE_OPTIONS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              {errors.form && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] px-3 py-2 rounded-lg">
                  {errors.form}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 rounded-xl bg-[#B45309] hover:bg-[#92400E] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {saving ? 'Save ho raha...' : profile ? 'Profile Update Karein' : `Register Karein (+${REGISTER_BONUS_POINTS} pts)`}
              </button>
            </form>
          )}
        </section>
      </main>

      <BottomNav activePage="profile" orderCount={activeCount} />
    </div>
  );
}
