import { Navigate, useLocation } from 'react-router';

/**
 * Remplace l'adresse par une autre page. Ses paramètres restent : `Layout` y lit les échecs de connexion.
 */
export function Redirect({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={{ pathname: to, search }} replace />;
}
