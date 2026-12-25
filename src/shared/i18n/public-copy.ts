import type {FormLanguageCode} from '../form-languages.ts';
import {PUBLIC_COPY_EN, type PublicCopyBundle, type PublicCopyKey} from './public-copy-base.ts';
import {PUBLIC_COPY_1} from './public-copy-1.ts';
import {PUBLIC_COPY_2} from './public-copy-2.ts';
import {PUBLIC_COPY_3} from './public-copy-3.ts';
import {PUBLIC_COPY_4} from './public-copy-4.ts';

export const PUBLIC_COPY_DICT: Record<FormLanguageCode, PublicCopyBundle> = {
  en: PUBLIC_COPY_EN,
  ...PUBLIC_COPY_1,
  ...PUBLIC_COPY_2,
  ...PUBLIC_COPY_3,
  ...PUBLIC_COPY_4,
};

export {PUBLIC_COPY_EN};
export type {PublicCopyBundle, PublicCopyKey};
