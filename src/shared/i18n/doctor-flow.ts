import type {FormLanguageCode} from '../form-languages.ts';
import {
  DOCTOR_FLOW_EN,
  type DoctorFlowBundle,
  type DoctorFlowKey,
} from './doctor-flow-base.ts';
import {DOCTOR_FLOW_1} from './doctor-flow-1.ts';
import {DOCTOR_FLOW_2} from './doctor-flow-2.ts';
import {DOCTOR_FLOW_3} from './doctor-flow-3.ts';
import {DOCTOR_FLOW_4} from './doctor-flow-4.ts';

export {DOCTOR_FLOW_EN};
export type {DoctorFlowKey, DoctorFlowBundle};

export const DOCTOR_FLOW_DICT: Record<FormLanguageCode, DoctorFlowBundle> = {
  en: DOCTOR_FLOW_EN,
  ...DOCTOR_FLOW_1,
  ...DOCTOR_FLOW_2,
  ...DOCTOR_FLOW_3,
  ...DOCTOR_FLOW_4,
};
