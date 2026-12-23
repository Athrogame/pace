# Pace Mobile

Native iOS and Android development preview, created with Expo SDK 58 and TypeScript. The initial app uses local fictional data; it deliberately does not access anyone's real Pace account.

## Run
```sh
npm ci
npm start
# choose iOS, Android, or web for development
npm run typecheck
npm test
```

The prototype includes a Today dashboard, a sample study timer, task completion, weekly sleep outlook, daily check-in and light/dark mode. Changes disappear on restart. The preview check-in mode is illustrative; Pace's Python planner remains the authoritative implementation.

## Integration milestones
1. **Current:** native layout, fixtures, local interactions, UI and API contracts. No production changes.
2. **Native authentication:** use a first-party native auth session, authorization code + PKCE and OS secure credential storage. Preserve Pace age/parent-consent requirements, account ownership, logout and token expiry. Do not expose the database URL, service-role keys or reuse a browser session ID as a bearer token.
3. **Read-only sync:** validated `/plan`, `/tasks`, `/checkins`, `/mode` and `/coach` payloads. Use an isolated test account/database and preserve server-calculated mode, timing and safety responses.
4. **Writes and offline:** tasks, timer logging, check-ins, decision comparisons and calendar imports. Add retry/conflict handling and accessible native navigation.
5. **Release:** iOS and Android device tests, privacy review, accessibility, distribution and optional notifications (opt-in). No app-store or Expo cloud subscription is purchased or activated by this prototype.

`src/contracts.ts` lists the current web endpoints. Only the standalone public config probe is implemented; production user routes are intentionally not connected. The existing website and AI configuration are unaffected.
