// Existing browser routes, retained as the mobile integration contract.
// Native sign-in and age/consent flow must be added before calling user routes.
export const paceOrigin = 'https://pace-athrogame.vercel.app';
export const routes = {
  authConfig: '/auth/config',
  authMe: '/auth/me',
  ageStatus: '/age/status',
  plan: '/plan',
  week: '/plan?weeks=true',
  tasks: '/tasks',
  checkIns: '/checkins',
  mode: '/mode',
  coach: '/coach',
  compare: '/decision',
} as const;

// This read-only fetch is public and transmits no credentials or user data.
// The feature UI must not call authenticated endpoints until native auth exists.
export async function checkPublicConfiguration(origin = paceOrigin, fetchImpl = fetch) {
  const url = new URL(routes.authConfig, origin);
  if (url.protocol !== 'https:') throw new Error('Pace requires HTTPS.');
  const response = await fetchImpl(url.toString(), {method:'GET', credentials:'omit'});
  if (!response.ok) throw new Error(`Pace returned ${response.status}`);
  const config = await response.json();
  return {reachable:true, googleConfigured: typeof config.google_client_id === 'string'};
}
