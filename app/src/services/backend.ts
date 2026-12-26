import { Platform } from 'react-native';

import { API_URL, AUTH_ORIGIN, NEON_AUTH_URL, backendConfigured } from '../config/backend';
import { createApiClient, type ApiClient } from './api';
import { createNeonAuth, type NeonAuth } from './neonAuth';

export interface Backend {
  auth: NeonAuth;
  api: ApiClient;
}

/** The configured backend, or null when the app runs in its original on-device mode. */
export const backend: Backend | null = backendConfigured()
  ? (() => {
      // Browsers set the Origin header themselves; native requests have to send one explicitly.
      const auth = createNeonAuth({ baseUrl: NEON_AUTH_URL, origin: Platform.OS === 'web' ? undefined : AUTH_ORIGIN });
      return { auth, api: createApiClient({ baseUrl: API_URL, getToken: auth.getToken }) };
    })()
  : null;
