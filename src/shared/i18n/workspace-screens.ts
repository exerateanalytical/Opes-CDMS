/**
 * @module shared/i18n/workspace-screens
 *
 * Aggregates all 20-language translations for OPES CDMS internal workspace views,
 * governance consoles, registers, and modal dialogs.
 */
import type {FormLanguageCode} from '../form-languages.ts';
import {WORKSPACE_SCREENS_A} from './workspace-screens-a.ts';
import {WORKSPACE_SCREENS_B} from './workspace-screens-b.ts';
import {WORKSPACE_SCREENS_EN, type WorkspaceScreensKey} from './workspace-screens-base.ts';

export {WORKSPACE_SCREENS_EN};
export type {WorkspaceScreensKey};

export const WORKSPACE_SCREENS_DICT: Record<
  Exclude<FormLanguageCode, 'en'>,
  Record<WorkspaceScreensKey, string>
> = {
  ...WORKSPACE_SCREENS_A,
  ...WORKSPACE_SCREENS_B,
};
