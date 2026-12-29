import { useCallback, useEffect, useState } from 'react';
import { backendUrl } from '../data/source';
import { hasSession, signOut } from './auth';
import { LoginScreen } from './LoginScreen';
import { Panel } from './Panel';

export function AdminApp() {
  const [signedIn, setSignedIn] = useState(hasSession);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    document.title = 'Panel — Buda Belleza';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.append(robots);
    return () => robots.remove();
  }, []);

  const leave = useCallback((reason?: string) => {
    signOut();
    setNotice(reason);
    setSignedIn(false);
  }, []);

  if (backendUrl === undefined) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="text-ink-900 text-xl font-semibold">El panel todavía no está activo</h1>
          <p className="text-ink-600 mt-2 text-sm">Falta conectar este sitio con su servidor.</p>
        </div>
      </main>
    );
  }
  if (!signedIn) {
    return (
      <LoginScreen
        notice={notice}
        onSignedIn={() => {
          setNotice(undefined);
          setSignedIn(true);
        }}
      />
    );
  }
  return <Panel onSignOut={leave} />;
}
