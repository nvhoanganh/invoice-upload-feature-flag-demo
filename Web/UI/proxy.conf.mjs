// Environment files are loaded by the launcher/prestart script; only this server
// reads the proxy target. It is not part of Angular's browser configuration.
import { existsSync } from 'node:fs';
for (const name of ['.env.local', '.env', '../../.env']) {
  if (existsSync(name)) process.loadEnvFile(name);
}
export default {
  '/ScanInvoice': { target: process.env.INVOICE_API_TARGET || 'http://127.0.0.1:8080', secure: false },
};
