/**
 * Libellés des groupes de comptes dans l'Espace Admin : ceux de
 * `src/lib/auth/groups.ts`, sauf pour une entreprise, qui n'a ni bureau ni
 * animateur·rice·s. Les identifiants (`admin`, `animateur`…) ne changent pas.
 */
import { AUTH_GROUPS, type AuthGroup } from '../../lib/auth/groups';
import { SERVICES } from '../../lib/offre';

export const GROUPES: Record<AuthGroup, { label: string; description: string }> = SERVICES
	? {
			...AUTH_GROUPS,
			admin: { ...AUTH_GROUPS.admin, label: 'Administration' },
			animateur: { label: 'Collaborateur·rice', description: 'Accès aux pages réservées.' },
		}
	: AUTH_GROUPS;
