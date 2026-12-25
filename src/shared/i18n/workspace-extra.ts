import type {FormLanguageCode} from '../form-languages.ts';
import {
  WORKSPACE_EXTRA_EN,
  type WorkspaceExtraBundle,
  type WorkspaceExtraKey,
} from './workspace-extra-base.ts';
import {WORKSPACE_EXTRA_1} from './workspace-extra-1.ts';
import {WORKSPACE_EXTRA_2} from './workspace-extra-2.ts';
import {WORKSPACE_EXTRA_3} from './workspace-extra-3.ts';
import {WORKSPACE_EXTRA_4} from './workspace-extra-4.ts';

export {WORKSPACE_EXTRA_EN};
export type {WorkspaceExtraKey, WorkspaceExtraBundle};

export const WORKSPACE_EXTRA_DICT: Record<FormLanguageCode, WorkspaceExtraBundle> = {
  en: WORKSPACE_EXTRA_EN,
  ...WORKSPACE_EXTRA_1,
  ...WORKSPACE_EXTRA_2,
  ...WORKSPACE_EXTRA_3,
  ...WORKSPACE_EXTRA_4,
};
