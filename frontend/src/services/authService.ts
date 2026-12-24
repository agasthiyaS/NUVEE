import { apiRequest } from '@/services/apiClient';
import { User, UserRole } from '@/types';

interface ApiUserResponse {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  joined_at: string;
}

interface ApiAuthResponse {
  access_token: string;
  token_type: string;
  user: ApiUserResponse;
}

export interface OTPRequestResponse {
  detail: string;
  email: string;
  expires_in_seconds: number;
  resend_cooldown_seconds: number;
}

function mapApiUser(apiUser: ApiUserResponse): User {
  return {
    id: apiUser.id,
    name: apiUser.name,
    email: apiUser.email,
    role: apiUser.role,
    phone: apiUser.phone ?? undefined,
    joinedAt: apiUser.joined_at,
    addresses: [],
  };
}

export async function loginCustomer(
  email: string,
  password: string
): Promise<{ user: User; token: string }> {
  const res = await apiRequest<ApiAuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return { user: mapApiUser(res.user), token: res.access_token };
}

export async function requestRegistrationOtp(
  name: string,
  email: string,
  password: string
): Promise<OTPRequestResponse> {
  return apiRequest<OTPRequestResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    }),
  });
}

export async function verifyRegistrationOtp(
  email: string,
  otp: string
): Promise<{ user: User; token: string }> {
  const res = await apiRequest<ApiAuthResponse>('/auth/register/verify-otp', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
    }),
  });
  return { user: mapApiUser(res.user), token: res.access_token };
}

export async function resendRegistrationOtp(
  email: string
): Promise<OTPRequestResponse> {
  return apiRequest<OTPRequestResponse>('/auth/register/resend-otp', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function loginAdmin(
  email: string,
  password: string
): Promise<{ user: User; token: string }> {
  const res = await apiRequest<ApiAuthResponse>('/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return { user: mapApiUser(res.user), token: res.access_token };
}

export async function fetchCurrentUser(token: string): Promise<User> {
  const res = await apiRequest<ApiUserResponse>('/auth/me', {
    method: 'GET',
    token,
  });
  return mapApiUser(res);
}

export async function logoutSession(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await apiRequest<{ detail: string }>('/auth/logout', {
      method: 'POST',
      token,
    });
  } catch {
    // Ignore network/expired-token errors during client logout
  }
}

export async function requestPasswordReset(email: string): Promise<string> {
  return `If an account exists for ${email}, password reset instructions will be sent.`;
}
