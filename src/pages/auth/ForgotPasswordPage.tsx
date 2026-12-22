import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestPasswordReset } from '@/services/authService';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    const msg = await requestPasswordReset(email);
    setStatusMessage(msg);
    setLoading(false);
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md border border-cream/20 bg-chocolate/70 p-8 sm:p-10 space-y-8">
        <div className="text-center space-y-3">
          <NuveeLogo size="lg" />
          <h1 className="font-serif text-3xl font-normal text-cream">
            Reset Password
          </h1>
          <p className="text-xs text-cream/65">
            Enter the email associated with your NUVEE account.
          </p>
        </div>

        {statusMessage ? (
          <div className="space-y-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-cream" />
            <p className="text-sm text-cream/85">{statusMessage}</p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/login">Return to Sign In</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="reset-email">Email Address</Label>
              <Input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <Button type="submit" size="lg" disabled={loading} className="w-full">
              {loading ? 'Sending...' : 'Send Reset Instructions'}
            </Button>
          </form>
        )}

        <div className="border-t border-cream/15 pt-5 text-center text-xs text-cream/70">
          <Link
            to="/login"
            className="uppercase tracking-[0.16em] text-cream underline underline-offset-4"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
