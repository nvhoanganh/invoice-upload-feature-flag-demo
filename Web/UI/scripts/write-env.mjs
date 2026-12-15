import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Angular does not expose shell variables automatically. Load ignored local files,
// then write ONLY the public client-side ID. Server/API keys never enter the bundle.
for (const relative of ['../.env.local', '../.env', '../../../.env']) {
  const path = fileURLToPath(new URL(relative, import.meta.url));
  if (existsSync(path)) process.loadEnvFile(path);
}
const clientSideId = process.env.LAUNCHDARKLY_CLIENT_SIDE_ID
  || process.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID || '';
if (clientSideId.startsWith('sdk-') || clientSideId.startsWith('api-')) {
  throw new Error('Use a public LaunchDarkly client-side ID, never a server SDK or API key.');
}
const target = new URL('../src/environments/environment.generated.ts', import.meta.url);
mkdirSync(new URL('../src/environments/', import.meta.url), { recursive: true });
writeFileSync(target, `// Generated locally; only the public client-side ID is browser-visible.\nexport const environment = ${JSON.stringify({ clientSideId })};\n`);
