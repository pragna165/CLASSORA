import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, GraduationCap, Info, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useClassora } from '../context/ClassoraContext';
import { apiClient } from '../services/apiClient';

const ATRIUM_IMG_PATH = '/src/assets/images/campus_atrium_login_1796464301571.jpg';

export function LoginPage() {
  const { login, setCurrentPage, isFirebaseActive, isSyncing } = useClassora();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await login(email, password);
    if (!res.ok) {
      setError(res.error ?? 'Unable to sign in.');
    }
  };

  const fillDemoAccount = (role: 'ADMIN' | 'FACULTY' | 'STUDENT', customEmail?: string) => {
    setError(null);
    if (role === 'ADMIN') {
      setEmail('admin@classora.demo');
      setPassword('Admin@123');
    } else if (role === 'FACULTY') {
      setEmail('faculty@classora.demo');
      setPassword('Faculty@123');
    } else {
      setEmail(customEmail ?? 'student@classora.demo');
      setPassword('Student@123');
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      setForgotMessage('Enter your institutional email address.');
      return;
    }
    try {
      const res = await apiClient.auth.forgotPassword(forgotEmail.trim());
      setForgotMessage(res.message);
    } catch (err) {
      setForgotMessage(
        err instanceof Error
          ? err.message
          : 'Unable to contact authentication service for recovery guidance.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Visual */}
      <div className="hidden lg:block lg:col-span-5 relative bg-[#101828] overflow-hidden">
        {!imgFailed && (
          <img
            src={ATRIUM_IMG_PATH}
            alt="Contemporary university academic block stairwell and glass corridor"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#101828]/90 via-[#101828]/45 to-[#101828]/25" />
        <div className="relative z-10 h-full flex flex-col justify-between p-10 text-white">
          <button
            type="button"
            onClick={() => setCurrentPage('landing')}
            className="self-start text-left"
          >
            <BrandLogo size="md" inverted />
          </button>

          <div className="max-w-md">
            <p className="text-xs font-semibold text-blue-300 tracking-wide">
              Academic Space Management
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight">
              Find Space. Focus on Learning.
            </h1>
            <p className="mt-3 text-sm text-slate-200 leading-relaxed">
              Centralized room inventory across SVB and SMVB blocks with real-time timetable overlap verification.
            </p>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-12 lg:px-20 py-10">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between mb-8">
            <button
              type="button"
              onClick={() => setCurrentPage('landing')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#101828] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" />
            </div>
          </div>

          <h2 className="font-display text-2xl font-bold text-[#101828]">
            Sign in to CLASSORA
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Access your role-specific workspace for room discovery or timetable administration.
          </p>

          {!isFirebaseActive && (
            <div className="mt-5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Local MVP Auth Active:</span> Connected to the Express + persistent local JSON backend (no live Supabase connection). Demo credentials are strictly for local MVP testing.
              </div>
            </div>
          )}

          {!showForgot ? (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@classora.demo"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(true);
                      setForgotEmail(email);
                      setForgotMessage(null);
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isSyncing}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {isSyncing ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4 bg-white p-5 border border-slate-200 rounded-xl">
              <div className="text-sm font-semibold text-[#101828]">Password Recovery</div>
              <p className="text-xs text-slate-600">
                Enter your registered CLASSORA email address to check recovery instructions.
              </p>
              <input
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="faculty@classora.demo"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
              {forgotMessage && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  {forgotMessage}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Back to Login
                </button>
              </div>
            </form>
          )}

          {/* Demo Accounts Box */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-500 mb-3">
              Demo Credentials (Click to Autofill)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemoAccount('STUDENT')}
                className="text-left p-3 bg-white border border-slate-200 hover:border-[#16A34A] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#16A34A]">
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>Student</span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-slate-700 truncate">
                  student@classora.demo
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Pass: Student@123
                </div>
              </button>

              <button
                type="button"
                onClick={() => fillDemoAccount('FACULTY')}
                className="text-left p-3 bg-white border border-slate-200 hover:border-[#2563EB] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2563EB]">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>Faculty</span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-slate-700 truncate">
                  faculty@classora.demo
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Pass: Faculty@123
                </div>
              </button>

              <button
                type="button"
                onClick={() => fillDemoAccount('ADMIN')}
                className="text-left p-3 bg-white border border-slate-200 hover:border-[#7C3AED] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7C3AED]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Admin</span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-slate-700 truncate">
                  admin@classora.demo
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Pass: Admin@123
                </div>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>Other student sections:</span>
              <button
                type="button"
                onClick={() => fillDemoAccount('STUDENT', 'diya.aids@classora.demo')}
                className="text-[#2563EB] hover:underline font-medium"
              >
                AIDS A
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => fillDemoAccount('STUDENT', 'rohan.puc@classora.demo')}
                className="text-[#2563EB] hover:underline font-medium"
              >
                PUC PCMC
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => fillDemoAccount('STUDENT', 'meera.aimlc@classora.demo')}
                className="text-[#D97706] hover:underline font-medium"
              >
                AIML C (Not Configured)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
