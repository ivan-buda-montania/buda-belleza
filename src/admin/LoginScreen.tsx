import { useState, type FormEvent } from 'react';
import { FormField } from '../components/forms/FormField';
import { Logotype } from '../components/layout/Logotype';
import { Button } from '../components/ui/Button';
import { confirmReset, requestReset, setFirstPassword, signIn } from './auth';
import { ErrorNote, errorMessage } from './Dialog';

type Step = 'sign-in' | 'first-password' | 'request-code' | 'confirm-code';

const copy: Record<Step, { title: string; hint?: string; action: string }> = {
  'sign-in': { title: 'Panel de productos', action: 'Entrar' },
  'first-password': {
    title: 'Crea tu contraseña',
    hint: 'Reemplaza la contraseña temporal que recibiste por correo.',
    action: 'Guardar y entrar',
  },
  'request-code': {
    title: 'Recupera tu acceso',
    hint: 'Te enviaremos un código por correo.',
    action: 'Enviar código',
  },
  'confirm-code': {
    title: 'Escribe el código',
    hint: 'Revisa tu correo, también en spam.',
    action: 'Cambiar contraseña',
  },
};

const PASSWORD_HINT = 'Mínimo 10 caracteres, con letras minúsculas y números.';

export function LoginScreen({ notice, onSignedIn }: { notice?: string; onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice ?? '');

  const goTo = (next: Step) => {
    setStep(next);
    setPassword('');
    setError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const user = email.trim().toLowerCase();
    try {
      if (step === 'request-code') {
        await requestReset(user);
        goTo('confirm-code');
      } else if (step === 'sign-in') {
        const pending = await signIn(user, password);
        if (pending === null) return onSignedIn();
        setChallenge(pending);
        goTo('first-password');
      } else {
        if (step === 'first-password') {
          await setFirstPassword(user, password, challenge);
        } else {
          await confirmReset(user, code.trim(), password);
          await signIn(user, password);
        }
        onSignedIn();
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const choosing = step === 'first-password' || step === 'confirm-code';

  return (
    <main className="bg-canvas grid min-h-dvh place-items-center p-5">
      <form
        onSubmit={submit}
        className="bg-surface rounded-panel ring-ink-900/[0.06] flex w-full max-w-sm flex-col gap-5 p-6 shadow-[var(--shadow-e2)] ring-1 sm:p-8"
      >
        <Logotype />
        <div>
          <h1 className="text-ink-900 text-xl font-semibold">{copy[step].title}</h1>
          {copy[step].hint && <p className="text-ink-600 mt-1 text-sm">{copy[step].hint}</p>}
        </div>
        {step !== 'first-password' && (
          <FormField
            id="acceso-correo"
            name="email"
            label="Correo"
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
        {step === 'confirm-code' && (
          <FormField
            id="acceso-codigo"
            name="code"
            label="Código"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        )}
        {step !== 'request-code' && (
          <FormField
            key={step}
            id="acceso-contrasena"
            name="password"
            label={choosing ? 'Nueva contraseña' : 'Contraseña'}
            type="password"
            autoComplete={choosing ? 'new-password' : 'current-password'}
            hint={choosing ? PASSWORD_HINT : undefined}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Un momento…' : copy[step].action}
        </Button>
        <Button
          variant="ghost"
          onClick={() => goTo(step === 'sign-in' ? 'request-code' : 'sign-in')}
        >
          {step === 'sign-in' ? 'Olvidé mi contraseña' : 'Volver a iniciar sesión'}
        </Button>
      </form>
    </main>
  );
}
