import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { loginCustomer } from '@/services/authService';
import { useAuthStore } from '@/store/useAuthStore';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function CustomerLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') ?? '/account';

  const loginSuccess = useAuthStore((s) => s.loginSuccess);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError('');
    try {
      const { user, token } = await loginCustomer(values.email, values.password);
      loginSuccess(user, token);
      navigate(redirect, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  return (
    <div className="flex min-h-[82vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md border border-cream/20 bg-chocolate/70 p-8 sm:p-10 space-y-8">
        <div className="text-center space-y-3">
          <NuveeLogo size="lg" />
          <h1 className="font-serif text-3xl font-normal text-cream">
            Client Sign In
          </h1>
          <p className="text-xs text-cream/65">
            Access your NUVEE bag, saved addresses, and order history.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {serverError && (
            <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
              {serverError}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">Email Address</Label>
            <Input id="email" type="email" {...register('email')} />
            {errors.email && (
              <p className="text-xs text-red-300">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                to="/forgot-password"
                className="text-[11px] uppercase tracking-[0.14em] text-cream/65 hover:text-cream"
              >
                Forgot Password?
              </Link>
            </div>
            <Input id="password" type="password" {...register('password')} />
            {errors.password && (
              <p className="text-xs text-red-300">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Signing In...' : 'Sign In'}
          </Button>
        </form>

        <div className="border-t border-cream/15 pt-5 text-center text-xs text-cream/70">
          New to NUVEE?{' '}
          <Link
            to="/register"
            className="uppercase tracking-[0.16em] text-cream underline underline-offset-4"
          >
            Create an Account
          </Link>
        </div>
      </div>
    </div>
  );
}
