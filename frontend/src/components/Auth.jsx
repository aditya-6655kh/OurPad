import { useState } from 'react';
import api from '../api/axios';
import Brand from './Brand';

export default function Auth({ setToken, onBack }) {
  const [isLogin, setIsLogin] = useState(true);
  const [userDetail, setUserDetail] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handleSubmit = async event => {
    event.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api.post(isLogin ? '/login' : '/register', userDetail);
      localStorage.setItem('token', res.data.token);
      setToken(res.data.token);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  };
  return <div className="auth-page">
    <header className="site-header"><Brand /><button className="quiet-button" onClick={onBack}>← Back to home</button></header>
    <main className="auth-layout"><section className="auth-intro"><p className="eyebrow">Your next chapter starts here</p><h1>A little space.<br /><em>A lot of possibility.</em></h1><p>For the things you’re thinking about.<br />And the people you’re thinking with.</p><span className="auth-flourish" aria-hidden="true">OurPad.</span></section>
      <section className="auth-card" aria-labelledby="auth-title"><p className="eyebrow">Make yourself at home</p><h2 id="auth-title">{isLogin ? 'Welcome back.' : 'A fresh page.'}</h2><p className="auth-description">{isLogin ? 'Your ideas are right where you left them.' : 'Create an account and give your ideas a home.'}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <form onSubmit={handleSubmit} className="auth-form"><div><label htmlFor="username">Username</label><input id="username" type="text" autoComplete="username" required value={userDetail.username} onChange={event => setUserDetail({ ...userDetail, username: event.target.value })} /></div>
          {!isLogin && <div><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" required value={userDetail.email} onChange={event => setUserDetail({ ...userDetail, email: event.target.value })} /></div>}
          <div><label htmlFor="password">Password</label><input id="password" type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} required value={userDetail.password} onChange={event => setUserDetail({ ...userDetail, password: event.target.value })} /></div>
          <button className="primary" type="submit" disabled={busy}>{busy ? 'One moment…' : isLogin ? 'Step inside ↗' : 'Create your account ↗'}</button>
        </form><p className="auth-switch">{isLogin ? 'New to OurPad? ' : 'Already have a space here? '}<button type="button" disabled={busy} className="text-button" onClick={() => { setIsLogin(!isLogin); setError(''); }}>{isLogin ? 'Create an account' : 'Log in'}</button></p>
      </section>
    </main><footer className="auth-footer">A place to think, together.</footer>
  </div>;
}
