import type {FormLanguageCode} from '../form-languages.ts';
import {
  PUBLIC_FAQS_CATEGORIES,
  PUBLIC_FAQS_EN,
  PUBLIC_FAQS_KEYS,
  type LocalizedFaqEntry,
  type PublicFaqId,
} from './public-faqs-base.ts';
import {PUBLIC_FAQS_1} from './public-faqs-1.ts';
import {PUBLIC_FAQS_2} from './public-faqs-2.ts';

export const PUBLIC_FAQS_DICT: Record<FormLanguageCode, Record<PublicFaqId, LocalizedFaqEntry>> = {
  en: PUBLIC_FAQS_EN,
  ...PUBLIC_FAQS_1,
  ...PUBLIC_FAQS_2,
};

export function getLocalizedFaqs(lang: FormLanguageCode = 'en'): Array<{
  id: PublicFaqId;
  category: 'Forms' | 'Verification' | 'Compliance' | 'Interoperability';
  question: string;
  answer: string;
}> {
  const dict = PUBLIC_FAQS_DICT[lang] ?? PUBLIC_FAQS_EN;
  return PUBLIC_FAQS_KEYS.map((id) => ({
    id,
    category: PUBLIC_FAQS_CATEGORIES[id],
    question: dict[id]?.question || PUBLIC_FAQS_EN[id].question,
    answer: dict[id]?.answer || PUBLIC_FAQS_EN[id].answer,
  }));
}

export {PUBLIC_FAQS_CATEGORIES, PUBLIC_FAQS_EN, PUBLIC_FAQS_KEYS};
export type {LocalizedFaqEntry, PublicFaqId};
