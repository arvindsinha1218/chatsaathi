// Meta WhatsApp Embedded Signup in the browser.
// 1. Load Facebook's JS SDK and open FB.login with our Facebook Login for Business configuration.
// 2. FB.login returns a one-time `code`; the popup separately posts a WA_EMBEDDED_SIGNUP message with the
//    WhatsApp Business Account ID and Phone Number ID. The two can arrive in either order.
// 3. Once both are in, the caller sends them to our backend, which does the token exchange with the app secret.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

export type SignupResult = { code: string; wabaId: string; phoneNumberId: string };

let sdkPromise: Promise<any> | null = null;

export function loadFacebookSdk(appId: string, version: string): Promise<any> {
  if (window.FB) return Promise.resolve(window.FB);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    window.fbAsyncInit = () => {
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      resolve(window.FB);
    };
    const script = document.createElement('script');
    script.src = 'https://connect.facebook.net/en_US/sdk.js';
    script.async = true;
    script.defer = true;
    script.crossOrigin = 'anonymous';
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error('Could not load Facebook. Check your internet connection, or turn off ad or tracker blockers for this page.'));
    };
    document.body.appendChild(script);
  });
  return sdkPromise;
}

function isFacebookOrigin(origin: string) {
  return /^https:\/\/([a-z0-9-]+\.)*facebook\.com$/i.test(origin);
}

/**
 * Runs the popup and resolves with the code and ids. Rejects with a readable message when the user closes
 * the popup, Meta reports an error, or the ids never arrive.
 */
export function runEmbeddedSignup(opts: { appId: string; configId: string; version: string; coexistence: boolean }): Promise<SignupResult> {
  return loadFacebookSdk(opts.appId, opts.version).then(
    (FB) =>
      new Promise<SignupResult>((resolve, reject) => {
        let code: string | null = null;
        let ids: { wabaId: string; phoneNumberId: string } | null = null;
        let settled = false;
        let waitTimer: number | undefined;

        const finish = (err: Error | null) => {
          if (settled) return;
          settled = true;
          window.removeEventListener('message', onMessage);
          window.clearTimeout(waitTimer);
          if (err) reject(err);
          else resolve({ code: code!, ...ids! });
        };
        const tryResolve = () => {
          if (code && ids) finish(null);
        };

        const onMessage = (event: MessageEvent) => {
          if (!isFacebookOrigin(event.origin)) return;
          let data: any;
          try {
            data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          } catch {
            return;
          }
          if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;
          const evt = String(data.event ?? '');
          if (evt.startsWith('FINISH')) {
            const wabaId = String(data.data?.waba_id ?? '');
            const phoneNumberId = String(data.data?.phone_number_id ?? '');
            if (!wabaId || !phoneNumberId) {
              finish(new Error('Signup finished without a phone number. Please run it again and add your WhatsApp number in the last step.'));
              return;
            }
            ids = { wabaId, phoneNumberId };
            tryResolve();
          } else if (evt === 'CANCEL') {
            const step = data.data?.current_step ? ` (closed at: ${data.data.current_step})` : '';
            const msg = data.data?.error_message ? `Meta reported: ${data.data.error_message}` : `Signup was closed before it finished${step}.`;
            finish(new Error(msg));
          } else if (evt === 'ERROR') {
            finish(new Error(`Meta reported an error: ${data.data?.error_message ?? 'unknown error'}`));
          }
        };
        window.addEventListener('message', onMessage);

        // FB.login needs a plain (non-async) callback.
        FB.login(
          (response: any) => {
            const c = response?.authResponse?.code;
            if (!c) {
              finish(new Error('Facebook login was cancelled.'));
              return;
            }
            code = c;
            tryResolve();
            // The ids normally arrive within a second of the code.
            waitTimer = window.setTimeout(() => finish(new Error('Meta did not send the WhatsApp account details. Please try again.')), 15000);
          },
          {
            config_id: opts.configId,
            response_type: 'code',
            override_default_response_type: true,
            extras: {
              setup: {},
              featureType: opts.coexistence ? 'whatsapp_business_app_onboarding' : '',
              sessionInfoVersion: '3',
            },
          },
        );
      }),
  );
}
