import { useState, useCallback, FormEvent } from 'react';
import { AppButton, TextField, AppCallout } from '@/components/ui';
import { t } from '@/lib/i18n';
import { useAuth } from '@/stores/auth';

export default function LoginScreen() {
  const { login, status } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setError('');
      setLoading(true);
      try {
        await login(password);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        // Server returns 401 for wrong password; ApiError carries status
        setError(
          message.includes('401') || message.includes('unauthorized')
            ? t('auth.error')
            : message || t('auth.error')
        );
      } finally {
        setLoading(false);
      }
    },
    [login, password]
  );

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 text-center">
          <h1 className="text-headline-large mb-2 font-medium">{t('auth.title')}</h1>
          <p className="text-on-surface-variant text-body-medium">{t('auth.subtitle')}</p>
        </div>

        <form onSubmit={handleSubmit}>
          {error && (
            <AppCallout
              variant="error"
              icon="material-symbols:error-rounded"
              className="text-body-small mb-4"
            >
              {error}
            </AppCallout>
          )}

          <TextField
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoFocus
            fullWidth
            helperText={t('auth.passwordHint')}
            error={Boolean(error)}
          />

          <div className="mt-4">
            <AppButton
              type="submit"
              variant="filled"
              loading={loading}
              icon="material-symbols:login-rounded"
            >
              {t('auth.signIn')}
            </AppButton>
          </div>
        </form>

        {status === 'checking' && (
          <div className="text-on-surface-variant mt-4 text-center">{t('common.loading')}</div>
        )}
      </div>
    </div>
  );
}
