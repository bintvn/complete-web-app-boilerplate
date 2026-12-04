/* eslint-disable react-refresh/only-export-components */
import { Navigate, Outlet, type RouteObject, useLocation } from 'react-router';
import { lazy } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { PublicLayout } from '@/layout';

const SignInPage = lazy(() => import('../../pages/auth/sign-in'));
const SignUpPage = lazy(() => import('../../pages/auth/sign-up'));
const EmailVerificationPage = lazy(
  () => import('../../pages/auth/email-verification')
);
const ForgotPasswordPage = lazy(
  () => import('../../pages/auth/forgot-password')
);

function PublicRoute() {
  const { user } = useAuth();
  const location = useLocation();
  const from = location.state?.from;
  const safeFrom =
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('/auth')
      ? from
      : '/';

  if (user) return <Navigate to={safeFrom} replace />;

  return (
    <PublicLayout>
      <Outlet />
    </PublicLayout>
  );
}

const signUpComponent: RouteObject | undefined =
  import.meta.env.VITE_ENABLE_SIGN_UP &&
  import.meta.env.VITE_ENABLE_SIGN_UP === 'true'
    ? {
        path: '/auth/sign-up',
        element: <SignUpPage />,
      }
    : undefined;

export const publicRoutes: RouteObject[] = [
  {
    element: <PublicRoute />,
    children: [
      {
        path: '/auth/sign-in',
        element: <SignInPage />,
      },
      ...(signUpComponent ? [signUpComponent] : []),
      {
        path: '/auth/forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/auth/email-verification',
        element: <EmailVerificationPage />,
      },
    ],
  },
];
