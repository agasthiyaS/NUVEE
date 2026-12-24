import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  requestRegistrationOtp,
  resendRegistrationOtp,
  verifyRegistrationOtp,
} from '@/services/authService';
import { useAuthStore } from '@/store/useAuthStore';

const registerSchema = z
  .object({
    name: z.string().min(2, 'Full name is required'),
    email: z.string().email('Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const registerCustomer = useAuthStore((s) => s.registerCustomer);

  const [step, setStep] = useState<'form' | 'otp' | 'success'>('form');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [serverError, setServerError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError('');
    setStatusMessage('');
    try {
      const res = await requestRegistrationOtp(
        values.name,
        values.email,
        values.password
      );
      setPendingEmail(res.email);
      setCooldown(res.resend_cooldown_seconds);
      setOtp('');
      setStatusMessage(res.detail || 'Verification code sent to your email.');
      setStep('otp');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    const cleaned = otp.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setServerError('Please enter the 6-digit verification code.');
      return;
    }

    setVerifying(true);
    try {
      const { user, token } = await verifyRegistrationOtp(pendingEmail, cleaned);
      registerCustomer(user, token);
      setStatusMessage('Email verified and account created successfully.');
      setStep('success');
      window.setTimeout(() => {
        navigate('/account', { replace: true });
      }, 1200);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'OTP verification failed.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || resending) return;
    setServerError('');
    setResending(true);
    try {
      const res = await resendRegistrationOtp(pendingEmail);
      setCooldown(res.resend_cooldown_seconds);
      setOtp('');
      setStatusMessage(res.detail || 'A new verification code has been sent.');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to resend code.'
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-[82vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md border border-cream/20 bg-chocolate/70 p-8 sm:p-10 space-y-8">
        <div className="text-center space-y-3">
          <NuveeLogo size="lg" />
          <h1 className="font-serif text-3xl font-normal text-cream">
            {step === 'form' && 'Create Account'}
            {step === 'otp' && 'Verify Email'}
            {step === 'success' && 'Account Verified'}
          </h1>
          <p className="text-xs text-cream/65">
            {step === 'form' &&
              'Join the NUVEE house for private previews and seamless checkout.'}
            {step === 'otp' &&
              `Enter the 6-digit code sent to ${pendingEmail}.`}
            {step === 'success' &&
              'OTP verification successful. Welcome to NUVEE.'}
          </p>
        </div>

        {step === 'success' ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-cream" />
            <div className="border border-cream/30 bg-maroon/60 p-4 text-xs text-cream">
              Account registration successful. Redirecting to your account...
            </div>
            <Button asChild className="w-full">
              <Link to="/account">Go to My Account</Link>
            </Button>
          </div>
        ) : step === 'otp' ? (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            {statusMessage && (
              <div className="flex items-start gap-2.5 border border-cream/30 bg-maroon/50 p-3 text-xs text-cream">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-cream" />
                <span>{statusMessage}</span>
              </div>
            )}

            {serverError && (
              <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
                {serverError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="otp">6-Digit Verification Code</Label>
              <Input
                id="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                className="text-center text-xl tracking-[0.45em]"
              />
              <p className="text-[11px] text-cream/55">
                Code expires in 5 minutes and can only be used once.
              </p>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={verifying}
              className="w-full"
            >
              {verifying ? 'Verifying...' : 'Verify & Create Account'}
            </Button>

            <div className="flex items-center justify-between pt-2 text-xs text-cream/70">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setServerError('');
                  setStatusMessage('');
                }}
                className="uppercase tracking-[0.14em] text-cream/75 underline underline-offset-4 hover:text-cream"
              >
                Change Email
              </button>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={cooldown > 0 || resending}
                className="uppercase tracking-[0.14em] text-cream underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resending
                  ? 'Sending...'
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : 'Resend Code'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {serverError && (
              <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
                {serverError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" {...register('name')} />
              {errors.name && (
                <p className="text-xs text-red-300">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" {...register('email')} />
              {errors.email && (
                <p className="text-xs text-red-300">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" {...register('password')} />
              {errors.password && (
                <p className="text-xs text-red-300">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-xs text-red-300">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? 'Sending Verification Code...' : 'Continue'}
            </Button>
          </form>
        )}

        <div className="border-t border-cream/15 pt-5 text-center text-xs text-cream/70">
          Already have an account?{' '}
          <Link
            to="/login"
            className="uppercase tracking-[0.16em] text-cream underline underline-offset-4"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
