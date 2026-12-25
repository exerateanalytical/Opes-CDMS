import type {FormLanguageCode} from '../form-languages.ts';
import {PUBLIC_PORTALS_EN, type PublicPortalsBundle, type PublicPortalsKey} from './public-portals-base.ts';
import {PUBLIC_PORTALS_1} from './public-portals-1.ts';
import {PUBLIC_PORTALS_2} from './public-portals-2.ts';
import {PUBLIC_PORTALS_3} from './public-portals-3.ts';
import {PUBLIC_PORTALS_4} from './public-portals-4.ts';

export const PUBLIC_PORTALS_DICT: Record<FormLanguageCode, PublicPortalsBundle> = {
  en: PUBLIC_PORTALS_EN,
  ...PUBLIC_PORTALS_1,
  ...PUBLIC_PORTALS_2,
  ...PUBLIC_PORTALS_3,
  ...PUBLIC_PORTALS_4,
};

export {PUBLIC_PORTALS_EN};
export type {PublicPortalsBundle, PublicPortalsKey};
