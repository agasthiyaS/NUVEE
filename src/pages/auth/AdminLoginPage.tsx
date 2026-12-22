import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { loginAdmin } from '@/services/authService';
import { useAuthStore } from '@/store/useAuthStore';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const loginSuccess = useAuthStore((s) => s.loginSuccess);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user, token } = await loginAdmin(email, password);
      loginSuccess(user, token);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cherry-900 px-4 py-16">
      <div className="w-full max-w-md border border-cream/25 bg-cherry-800 p-8 sm:p-10 space-y-8">
        <div className="text-center space-y-3">
          <NuveeLogo size="lg" />
          <div className="inline-flex items-center gap-2 border border-cream/20 px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-cream/75">
            <Shield className="h-3 w-3" />
            Atelier Administration
          </div>
          <h1 className="font-serif text-3xl font-normal text-cream">
            Executive Sign In
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="admin-email">Admin Email</Label>
            <Input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-password">Password</Label>
            <Input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? 'Verifying...' : 'Enter Admin Suite'}
          </Button>
        </form>

        <div className="border-t border-cream/15 pt-5 text-center text-xs text-cream/65">
          <Link to="/" className="hover:text-cream underline underline-offset-4">
            Return to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
