import { defineWidget } from '@perimeter/widget-runtime';
import { z } from 'zod';
import { App } from './app';

/**
 * Staff headshots from each person's MP Employees record (Employee 114, Bob
 * Carter; Employee 198, Randy Schlichting) — the same photos the staff
 * directory shows. MP serves default images without sign-in. The originals
 * are 1920px PNGs of 4–6 MB, so the widget asks for MP's 120px thumbnail.
 */
const MP_FILES = 'https://ministryplatform.perimeter.org/ministryplatformapi/files';
const BOB_CARTER_HEADSHOT = `${MP_FILES}/0a42c550-1c39-47d9-ae24-0f4d679bb87d?$thumbnail=true`;
const RANDY_SCHLICHTING_HEADSHOT = `${MP_FILES}/aa8ca611-ca43-4b28-ba79-745bb0525970?$thumbnail=true`;

export default defineWidget({
  name: 'celebration-notes',
  // 'optional', not 'required': anyone sees the cards, and the App asks for
  // sign-in only once a person is chosen. The endpoint itself still requires
  // a signed-in member; the API client attaches the token when there is one.
  auth: 'optional',
  // Host-page config arrives as data-* attributes (always strings). Give every
  // field a .default() or .optional() — zod 4 rejects a missing attribute.
  // No heading or intro: the host page introduces the widget above it.
  schema: z.object({
    bobCarterPhotoUrl: z
      .string()
      .default(BOB_CARTER_HEADSHOT)
      .describe(
        "Bob Carter's photo. Defaults to his MP staff headshot; initials show if it fails to load.",
      ),
    randySchlichtingPhotoUrl: z
      .string()
      .default(RANDY_SCHLICHTING_HEADSHOT)
      .describe(
        "Randy Schlichting's photo. Defaults to his MP staff headshot; initials show if it fails to load.",
      ),
    apiUrl: z.string().optional().describe('Override the perimeter-api base URL (advanced).'),
  }),
  App: ({ config, auth }) => <App config={config} auth={auth} />,
});
