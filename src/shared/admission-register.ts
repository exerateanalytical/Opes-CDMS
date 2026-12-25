import type {DocumentInstance, LabResultRow, MedicationRow, PatientRecord} from './types.ts';

export interface AdmissionRegisterRow {
  // Part 1 — Admission & Patient Identification (Columns 1–13)
  col1Date: string; // Date du jour (entered in RED)
  col2OrderMonth: string; // Numéro d'ordre du mois (1, 2, 3...)
  col3Case: string; // 1 = Nouveau Cas / New Case, 2 = Ancien Cas / Old Case
  col4Name: string; // Noms et prénoms / Name and Surname
  col5Sex: string; // M / F
  col6Age: string; // Age (yrs if >1 yr, months if <1 yr)
  col7Marital: string; // MM, MP, CO, CE/S, VE/W, DI
  col8Pregnant: string; // 1 = Pregnant, 2 = Not pregnant
  col9PatientCode: string; // YYMMDD + initials + mother's 1st letter (e.g. 130325TC-M)
  col10Occupation: string; // Occupation ou Profession
  col11Residence: string; // Lieu de résidence (quartier / village)
  col12Contact: string; // Contact et personne à prévenir
  col13History: string; // Antécédents du patient (Diabetes, HTA, HIV, allergies...)

  // Part 2 — Clinical Course, Discharge & Outcome Continuation (Columns 14–24)
  col14EntryDate: string; // Date d'entrée (dd/mm/yyyy)
  col15EntryDiagnosis: string; // Diagnostic d'entrée (ICD-10 / CIM-10)
  col16Investigations: string; // Examens demandés (TDR, TCK, NFS...)
  col17ReceivedTreatment: string; // Traitement reçu (drugs & major interventions)
  col18DischargeDate: string; // Date de sortie (dd/mm/yyyy)
  col19HospDays: string; // Nombre de jours d'hospitalisation
  col20DischargeDiagnosis: string; // Diagnostic de sortie (ICD-10 / CIM-10)
  col21RelayTreatment: string; // Traitement de relais
  col22Future: string; // Devenir / Future (Guéri, DAMA, Évadé, Référé, Décès)
  col23ReceiptIndigence: string; // N° de reçu / Indigence
  col24Observations: string; // Observations (appointments, instructions, referred...)
}

export type HeaderOrientation = 'horizontal' | 'vertical' | 'horizontal_with_vertical_sub';

export interface RegisterColumnSpec {
  colNum: number;
  key: keyof AdmissionRegisterRow;
  part: 1 | 2;
  frLabel: string;
  enLabel: string;
  shortLabel: string;
  subLabel?: string;
  headerOrientation: HeaderOrientation;
  singleHeaderLabel?: boolean;
  subPosition?: 'top' | 'bottom' | 'inline';
  subLines?: string[];
  example: string;
  enInstruction: string;
  frInstruction: string;
  minWidthPx: number;
  pdfWeight: number;
  isRedDate?: boolean;
  isDateSlash?: boolean;
  inputKind: 'text' | 'select' | 'code';
  options?: Array<{value: string; label: string}>;
}

export const ADMISSION_CASE_OPTIONS = [
  {value: '1', label: '1 · New Case / Nouveau Cas'},
  {value: '2', label: '2 · Old Case / Ancien Cas'},
];

export const ADMISSION_SEX_OPTIONS = [
  {value: 'M', label: 'M · Male / Masculin'},
  {value: 'F', label: 'F · Female / Féminin'},
];

export const ADMISSION_MARITAL_OPTIONS = [
  {value: 'MM', label: 'MM · Married Monogamous / Marié Monogame'},
  {value: 'MP', label: 'MP · Married Polygamous / Marié Polygame'},
  {value: 'CO', label: 'CO · Cohabitation'},
  {value: 'CE/S', label: 'CE/S · Single / Célibataire'},
  {value: 'VE/W', label: 'VE/W · Widow(er) / Veuf(ve)'},
  {value: 'DI', label: 'DI · Divorced / Divorcé(e)'},
];

export const ADMISSION_PREGNANT_OPTIONS = [
  {value: '1', label: '1 · Pregnant / Enceinte'},
  {value: '2', label: '2 · Not Pregnant / Non enceinte'},
];

export const ADMISSION_OUTCOME_OPTIONS = [
  {value: 'Guéri / Cured', label: 'Guéri / Cured'},
  {value: 'Référé / Referred', label: 'Référé / Referred'},
  {value: 'Contre référé / Counter referred', label: 'Contre référé / Counter referred'},
  {value: 'Sortie contre avis médical / DAMA', label: 'Sortie contre avis médical / DAMA'},
  {value: 'Évadé / Run away', label: 'Évadé / Run away'},
  {value: 'Décès / Died', label: 'Décès / Died'},
];

export const REGISTER_ROWS_PER_PAGE = 15;

export const MINSANTE_COL2_ROLLOVER_EXAMPLES: Array<{date: string; num: string}> = [
  {date: '06/01/2014', num: '1'},
  {date: '', num: '2'},
  {date: '07/01/2014', num: '13'},
  {date: '01/02/2014', num: '1'},
  {date: '', num: '2'},
];

export const MINSANTE_GENERAL_PRESENTATION = {
  enTitle: 'INSTRUCTIONS ON MAINTENANCE AND EXPLOITATION OF REGISTERS',
  frTitle: "INSTRUCTIONS DE TENUE ET D'EXPLOITATION DES REGISTRES",
  enSec1Heading: '1. General presentation',
  frSec1Heading: '1. Présentation générale',
  enSec1Paragraphs: [
    'The proposed designed register enables, even in a non-computerized environment, fast and clear reading of statistical information needed, as it is the case in most health facilities at the peripheral level of the health system in Cameroon.',
    'The main advantage lies in the fact that the researcher, manager, and / or the supervisor are exempt from exhausting research in records and from long manual calculations full of errors.',
    'Independently of other information to be recorded according to the register and workstation, the proposed left margin is a standard for all registers of health facilities.',
  ],
  frSec1Paragraphs: [
    "Le mode de tracé de registre qui est proposé permet, même dans un environnement non informatisé comme la plupart des formations sanitaires du niveau périphérique du système de santé camerounais, une lecture statistique rapide et nette des informations recherchées.",
    "Le principal avantage réside dans le fait que l'investigateur, le manager et/ou le superviseur sont dispensés de fouilles épuisantes de registres et de longs calculs manuels qui leur étaient imposés.",
    "Indépendamment des autres informations à enregistrer selon le Registre et le poste de travail, la marge gauche proposée devrait être un standard pour tous les registres des formations sanitaires.",
  ],
  enBanner: 'HOSPITALIZATION REGISTER',
  frBanner: "REGISTRE DU SERVICE D'HOSPITALISATION",
  enSubLead: 'This hospitalization register is kept by the ward charge for daily exploitations.',
  frSubLead: "Ce registre du service d'hospitalisation est tenu par le Major qui en fait l'exploitation au quotidien.",
  enWorkflowParagraphs: [
    "The ward charge signs the register every morning then transcribes the information collected at his level on three forms. Two of the forms are forwarded to the director of the facility and to the nursing superintendent every day before 10 o'clock with suggestions on improvement. The ward charge inquires weekly / daily on feedback from the hierarchy. The third form is kept in the facility.",
    'Documented innovations to improve quality service are introduced if needed and a report is forwarded to the hierarchy.',
    'The summary of data from this register is recorded every month in the Monthly Activity Report (MAR) and transmitted to the competent District Health Service (DHS) for compilation.',
  ],
  frWorkflowParagraphs: [
    "Le registre est visé tous les matins par le major qui transcrit toutes les informations exploitées à son niveau sur trois fiches. Deux fiches sont transmises, tous les jours avant 10 heures, au Directeur de l'institution et au surveillant général avec des propositions d'amélioration. Le major doit s'enquérir tous les jours du feedback de la hiérarchie. La troisième fiche est gardée dans le service.",
    "Des innovations documentées pour l'amélioration de la qualité du service sont introduites si besoin est et le compte rendu est fait à la hiérarchie.",
    "La synthèse des données de ce registre sera consignée tous les mois dans le Rapport Mensuel d'Activités (RMA) et transmise au Service de Santé de District (SSD) territorialement compétent pour compilation.",
  ],
};

export const MINSANTE_EXPLOITATION_SECTION = {
  enHeading: '3. Exploitation of registers:',
  frHeading: '3. Exploitation des registres:',
  enParagraphs: [
    'At the end of each day, the information (complete) should be reported on a daily collections sheet in 3 copies: one for the place of collection, one for the general supervisor if there is one and one for the head of the health facility.',
    'These data should be analyzed daily and constitute an aspect of self-evaluation. This continuous self-evaluation of activities should enable for each level of analysis, to take daily decisions that are necessary to improve the quality of services and healthcare: it is the permanent control regulator.',
  ],
  frParagraphs: [
    "À la fin de chaque journée, les informations (totaux) doivent être reportées sur une fiche de collecte journalière en 3 exemplaires : un pour le lieu de collecte, un pour le surveillant général s'il en existe un et un pour le responsable de la formation sanitaire.",
    "Ces données doivent faire l'objet d'une analyse quotidienne et constituent un pan de l'auto évaluation. Cette auto évaluation continue des activités doit permettre pour chaque niveau d'analyse, la prise des décisions quotidiennes qui s'imposent pour améliorer la qualité des services et soins ; c'est le contrôle régulateur permanent.",
  ],
};

export const ADMISSION_REGISTER_COLUMNS: RegisterColumnSpec[] = [
  // PART 1 — COLUMNS 1 TO 13 (Exact match to Left Page photo WA0026 — Part 1 pdfWeight total = 100.0)
  {
    colNum: 1,
    key: 'col1Date',
    part: 1,
    frLabel: 'Date',
    enLabel: 'Date',
    shortLabel: 'Date',
    headerOrientation: 'horizontal',
    singleHeaderLabel: true,
    example: '25/01/2026',
    enInstruction: 'Enter in this column the date of the day in RED.',
    frInstruction: 'Inscrire dans la colonne la date du jour en couleur ROUGE.',
    minWidthPx: 72,
    pdfWeight: 5.2,
    isRedDate: true,
    isDateSlash: true,
    inputKind: 'text',
  },
  {
    colNum: 2,
    key: 'col2OrderMonth',
    part: 1,
    frLabel: "N° d'ordre du Mois",
    enLabel: 'Monthly number',
    shortLabel: 'N° Ordre',
    headerOrientation: 'vertical',
    example: '1, 2, 3...',
    enInstruction:
      'Start the numbering from 1 at the beginning of each month. Result: At the end of the month, we will have the total number of patients received for that month.',
    frInstruction:
      "Inscrire dans la colonne le numéro d'ordre du patient. Recommencer la numérotation à 1 au début du mois. Résultat : À la fin du mois, on obtient le nombre total de malades reçus dans le service.",
    minWidthPx: 38,
    pdfWeight: 2.5,
    inputKind: 'code',
  },
  {
    colNum: 3,
    key: 'col3Case',
    part: 1,
    frLabel: 'Cas',
    enLabel: 'Case',
    shortLabel: 'Cas (1/2)',
    subLabel: '1- Nouveau/New · 2- Ancien/old',
    headerOrientation: 'horizontal_with_vertical_sub',
    subPosition: 'top',
    subLines: ['1- Nouveau/New', '2- Ancien/old'],
    example: '1',
    enInstruction:
      'Enter 1 if it is a new case (new pathology) or 2 if it is an old case (patient who came for a rendezvous). Chronic patients are considered as new cases during the first visit of the first yearly visit for this illness.',
    frInstruction:
      "Inscrire 1 si le patient est un nouveau cas (nouvelle pathologie) ou 2 s'il s'agit d'un ancien cas (patient venu pour un rendez-vous). Les malades chroniques sont considérés comme nouveau cas lors de la première visite annuelle pour cette maladie.",
    minWidthPx: 48,
    pdfWeight: 3.5,
    inputKind: 'select',
    options: ADMISSION_CASE_OPTIONS,
  },
  {
    colNum: 4,
    key: 'col4Name',
    part: 1,
    frLabel: 'Noms et Prénoms',
    enLabel: 'Names',
    shortLabel: 'Noms / Names',
    headerOrientation: 'horizontal',
    example: 'THADEE Christian',
    enInstruction: 'Clearly enter the name and surname of the patient.',
    frInstruction: 'Remplir lisiblement les noms et prénoms du patient.',
    minWidthPx: 316,
    pdfWeight: 24.5,
    inputKind: 'text',
  },
  {
    colNum: 5,
    key: 'col5Sex',
    part: 1,
    frLabel: 'Sexe',
    enLabel: 'Sex',
    shortLabel: 'Sexe',
    subLabel: 'M - Masculin /Male · F - Féminin /Female',
    headerOrientation: 'vertical',
    subPosition: 'top',
    subLines: ['M - Masculin /Male', 'F - Féminin /Female'],
    example: 'M',
    enInstruction: 'Enter M if the patient is masculine and F if she is feminine.',
    frInstruction: "Remplir M si le patient est de sexe masculin ou F s'il est de sexe féminin.",
    minWidthPx: 38,
    pdfWeight: 2.6,
    inputKind: 'select',
    options: ADMISSION_SEX_OPTIONS,
  },
  {
    colNum: 6,
    key: 'col6Age',
    part: 1,
    frLabel: 'Âge',
    enLabel: 'Age',
    shortLabel: 'Âge / Age',
    subLabel: "(préciser l'unité ans/mois/specify years/months)",
    headerOrientation: 'vertical',
    subPosition: 'inline',
    subLines: ["(préciser l'unité ans/mois/specify years/months)"],
    example: '15 yrs / 15 ans',
    enInstruction:
      'Enter the age of the patient while specifying the number: for patient above one year, the age is given in years (Example: for a patient aged 15 enter "15 yrs"); for a patient below 1 year, the age is given in months.',
    frInstruction:
      "Inscrire l'âge du patient en précisant l'unité : pour un patient âgé de plus d'un an, l'âge est donné en année (Exemple : pour un patient âgé de 15 ans inscrire « 15 ans ») ; pour un patient âgé de moins d'un an, l'âge est donné en mois.",
    minWidthPx: 42,
    pdfWeight: 2.8,
    inputKind: 'text',
  },
  {
    colNum: 7,
    key: 'col7Marital',
    part: 1,
    frLabel: 'Statut',
    enLabel: 'Marital Status',
    shortLabel: 'Statut',
    subLabel: 'MM=Mariée Monogame · MP=Mariée Polygame · CO=Concubinage · CE=Célibataire · VE=Veuve · DI=Divorcée',
    headerOrientation: 'vertical',
    singleHeaderLabel: true,
    subPosition: 'top',
    subLines: [
      'MM=Mariée Monogame  CO=Concubinage  VE=Veuve',
      'MP=Mariée Polygame  CE=Célibataire  DI=Divorcée',
    ],
    example: 'CE',
    enInstruction:
      'Enter in the column the matrimonial status of the patient during the visit, choose from the list the following options: MM = Married Monogamous regime; MP = Married Polygamous regime; CO = Cohabitation; S = Single; W = Widow; DI = Divorced.',
    frInstruction:
      'Inscrire dans la colonne le statut matrimonial du patient lors de sa visite. Choisir sur la liste d\'option ci-après : MM = Marié Régime Monogamique ; MP = Marié Régime polygamique ; CO = Cohabitation ; CE = Célibataire ; VE = Veuve (Veuf) ; DI = Divorcé.',
    minWidthPx: 50,
    pdfWeight: 3.6,
    inputKind: 'select',
    options: ADMISSION_MARITAL_OPTIONS,
  },
  {
    colNum: 8,
    key: 'col8Pregnant',
    part: 1,
    frLabel: 'Femme enceinte',
    enLabel: 'Pregnant',
    shortLabel: 'Enceinte',
    subLabel: '1- Oui /Yes · 2- Non /No',
    headerOrientation: 'vertical',
    subPosition: 'top',
    subLines: ['1- Oui /Yes', '2- Non /No'],
    example: '2',
    enInstruction: 'Enter 1 if the patient is a pregnant woman and 2 if not.',
    frInstruction: 'Inscrire 1 si le patient est une femme enceinte et 2 si non.',
    minWidthPx: 44,
    pdfWeight: 3.0,
    inputKind: 'select',
    options: ADMISSION_PREGNANT_OPTIONS,
  },
  {
    colNum: 9,
    key: 'col9PatientCode',
    part: 1,
    frLabel: 'Code patient',
    enLabel: 'patient code',
    shortLabel: 'Code Patient',
    headerOrientation: 'vertical',
    example: '130325TC-M',
    enInstruction:
      'Any patient entering the health facility receives a unique code. Assign a unique identification number to each patient to facilitate the monitoring of such visits. Number shall be composed of year/month/day of birth, the initials of the patient\'s name and the first letter of the name of his mother. The identification number of a child will be that of her mother with "-" and last two numbers of the year of birth of the child as an extension.',
    frInstruction:
      "Tout patient entrant dans la formation sanitaire reçoit un code unique. Attribuer un numéro d'identification unique à chaque patient afin de faciliter le suivi de ses visites. Le numéro est composé de l'année/mois/jour de la naissance, les initiales du nom du patient et la première lettre du nom de sa mère. Le numéro d'identification d'un enfant sera celui de sa mère avec « - » et deux derniers chiffres de l'année de naissance de l'enfant comme extension.",
    minWidthPx: 84,
    pdfWeight: 6.3,
    inputKind: 'code',
  },
  {
    colNum: 10,
    key: 'col10Occupation',
    part: 1,
    frLabel: 'Occupation',
    enLabel: 'Profession',
    shortLabel: 'Profession',
    subLabel: 'Préciser la profession / precise profession',
    headerOrientation: 'horizontal_with_vertical_sub',
    subPosition: 'bottom',
    subLines: ['Préciser la profession /', 'precise profession'],
    example: 'Student / Élève',
    enInstruction: "Write the patient's profession.",
    frInstruction: 'Inscrire la profession du patient.',
    minWidthPx: 130,
    pdfWeight: 10.0,
    inputKind: 'text',
  },
  {
    colNum: 11,
    key: 'col11Residence',
    part: 1,
    frLabel: 'Lieu de résidence',
    enLabel: 'Résidence',
    shortLabel: 'Résidence',
    subLabel: "Préciser localité d'habitation / Precise locality of house",
    headerOrientation: 'horizontal_with_vertical_sub',
    subPosition: 'bottom',
    subLines: ["Préciser localité d'habitation /", 'Precise locality of house'],
    example: 'Melen',
    enInstruction: 'Write the patient place of residence (neighbourhood / village).',
    frInstruction: 'Inscrire le lieu de résidence du patient (quartier / village).',
    minWidthPx: 130,
    pdfWeight: 10.0,
    inputKind: 'text',
  },
  {
    colNum: 12,
    key: 'col12Contact',
    part: 1,
    frLabel: 'Contact&Personne à prévenir',
    enLabel: 'Contact& person (N° Tel)',
    shortLabel: 'Contact / NOK',
    headerOrientation: 'horizontal',
    example: '77 75 92 19',
    enInstruction:
      'Register the phone number of the patient and if possible that of a person to contact in case of need. When the patient is a child, write the phone number of parent or guardian.',
    frInstruction:
      "Inscrire le numéro de téléphone du patient et si possible celui d'une personne à prévenir en cas de besoin. Lorsque le patient est un enfant, inscrire le numéro de téléphone du parent ou du tuteur.",
    minWidthPx: 206,
    pdfWeight: 16.0,
    inputKind: 'text',
  },
  {
    colNum: 13,
    key: 'col13History',
    part: 1,
    frLabel: 'Antécédents',
    enLabel: 'Past History',
    shortLabel: 'Antécédents',
    headerOrientation: 'horizontal',
    example: 'Hypertension known for 02 yrs / HTA connue depuis 02 ans',
    enInstruction:
      "Register contributing history to the diagnosis of the patient's pathology. Example: diabetes, hypertension, epigastric, tobacco, alcohol, HIV, hepatitis, allergies.",
    frInstruction:
      'Inscrire les antécédents contributifs au diagnostic de la pathologie du patient. Exemple : diabète, HTA, épigastralgie, tabac, alcool, VIH, Hépatite, Allergies...',
    minWidthPx: 130,
    pdfWeight: 10.0,
    inputKind: 'text',
  },

  // PART 2 — CONTINUATION COLUMNS 14 TO 24 (Exact match to Right Page photo WA0030 — Part 2 pdfWeight total = 100.0)
  {
    colNum: 14,
    key: 'col14EntryDate',
    part: 2,
    frLabel: "Date d'entrée",
    enLabel: 'Date of entry',
    shortLabel: 'Date Entrée',
    headerOrientation: 'vertical',
    example: '15/01/2014',
    enInstruction: 'Register the date the patient hospitalisation/observation under the format dd/mm/yyyy.',
    frInstruction: "Inscrire la date d'entrée du patient en hospitalisation/mise en observation sous le format : jj/mm/aaaa.",
    minWidthPx: 88,
    pdfWeight: 6.8,
    isDateSlash: true,
    inputKind: 'text',
  },
  {
    colNum: 15,
    key: 'col15EntryDiagnosis',
    part: 2,
    frLabel: "Diagnostic d'entrée",
    enLabel: 'Diagnosis of entry',
    shortLabel: 'Diag. Entrée',
    headerOrientation: 'vertical',
    example: 'Refer to ICD.10 / Se référer à la CIM.10',
    enInstruction:
      'Register the first diagnosis at admission of the patient. This diagnosis should be in conformity with the International Classification of Diseases (ICD-10). Differential diagnoses are recorded in the booklet or the patient record as appropriate. Example: severe malaria, stroke, burn, wound...',
    frInstruction:
      "Inscrire le diagnostic retenu lors de l'admission du patient. Ce diagnostic doit être conforme à la classification internationale des maladies (CIM-10). Les diagnostics différentiels sont portés dans le carnet ou le dossier du patient selon les cas. Exemple : paludisme grave, accident vasculaire cérébral, brûlure, plaie...",
    minWidthPx: 182,
    pdfWeight: 14.0,
    inputKind: 'text',
  },
  {
    colNum: 16,
    key: 'col16Investigations',
    part: 2,
    frLabel: 'Examens demandés',
    enLabel: 'Investigations',
    shortLabel: 'Examens',
    headerOrientation: 'vertical',
    example: 'TDR, TCK, NFS',
    enInstruction: 'Register tests requested during the admission and during the hospitalisation.',
    frInstruction: "Inscrire les examens demandés lors de l'admission en hospitalisation et au cours de celle-ci.",
    minWidthPx: 150,
    pdfWeight: 11.5,
    inputKind: 'text',
  },
  {
    colNum: 17,
    key: 'col17ReceivedTreatment',
    part: 2,
    frLabel: 'Traitement reçu',
    enLabel: 'Received Treatment',
    shortLabel: 'Traitement Reçu',
    headerOrientation: 'vertical',
    example: 'Injectable Artesunate / Artésunate injectable',
    enInstruction: 'Register the names of drugs received by the patient and any other major medical intervention.',
    frInstruction: 'Inscrire les noms de médicaments reçus par le patient et tout autre acte médical majeur.',
    minWidthPx: 144,
    pdfWeight: 11.0,
    inputKind: 'text',
  },
  {
    colNum: 18,
    key: 'col18DischargeDate',
    part: 2,
    frLabel: 'Date de sortie',
    enLabel: 'Date of discharge',
    shortLabel: 'Date Sortie',
    headerOrientation: 'vertical',
    example: '20/01/2014',
    enInstruction: 'Enter the date the patient is discharged in hospitalisation / under observation in the format dd/mm/yyyy.',
    frInstruction: 'Inscrire la date de sortie du patient en hospitalisation/mise en observation sous le format : jj/mm/aaaa.',
    minWidthPx: 84,
    pdfWeight: 6.5,
    isDateSlash: true,
    inputKind: 'text',
  },
  {
    colNum: 19,
    key: 'col19HospDays',
    part: 2,
    frLabel: "Nombre de jours d'hospitalisation",
    enLabel: 'Number of hospitalisation days',
    shortLabel: 'Nb Jours',
    headerOrientation: 'vertical',
    example: '6 days / 06 jours',
    enInstruction: 'Register the number of days the patient spent in hospital / under observation.',
    frInstruction: "Inscrire le nombre de jour que le patient a passé en hospitalisation/mise en observation.",
    minWidthPx: 58,
    pdfWeight: 4.5,
    inputKind: 'code',
  },
  {
    colNum: 20,
    key: 'col20DischargeDiagnosis',
    part: 2,
    frLabel: 'Diagnostic de sortie',
    enLabel: 'Discharge diagnosis',
    shortLabel: 'Diag. Sortie',
    headerOrientation: 'vertical',
    example: 'Refer to ICD.10 / Se référer à la CIM.10',
    enInstruction: 'Register the diagnosis withheld at discharge. This diagnosis should be in conformity with the International Classification of Diseases (ICD-10).',
    frInstruction: 'Inscrire le diagnostic retenu à la sortie du patient. Ce diagnostic doit être conforme à la classification internationale des maladies (CIM-10).',
    minWidthPx: 150,
    pdfWeight: 11.5,
    inputKind: 'text',
  },
  {
    colNum: 21,
    key: 'col21RelayTreatment',
    part: 2,
    frLabel: 'Traitement de relais',
    enLabel: 'relay treatment',
    shortLabel: 'Trait. Relais',
    headerOrientation: 'horizontal',
    example: 'ASAQ, Paracetamol',
    enInstruction: 'Register the names of drugs prescribed to the patient when he was discharged and any other major medical intervention.',
    frInstruction: 'Inscrire les noms de médicaments prescrits au patient à la sortie et tout autre acte médical majeur.',
    minWidthPx: 124,
    pdfWeight: 9.5,
    inputKind: 'text',
  },
  {
    colNum: 22,
    key: 'col22Future',
    part: 2,
    frLabel: 'Devenir',
    enLabel: 'Future',
    shortLabel: 'Devenir / Future',
    subLabel: 'Guéri · Contre référé · DAMA · Évadé · Référé · Décès',
    headerOrientation: 'vertical',
    subPosition: 'bottom',
    subLines: [
      '(Guéri, Sortie contre avis médical, évadé, référé, Décès)',
      '(Cured, discharged against medical advice, referred, run away, died)',
    ],
    example: "Referred to SA'A DH / Référé à l'HD de SA'A",
    enInstruction:
      "Enter the patient's progress. Example: cured, counter referred, discharged against medical advice, referred, run away, died.",
    frInstruction:
      "Inscrire l'évolution du patient. Exemples : guéris, contre référé, sortie contre avis médical, évadé, référé, décédé.",
    minWidthPx: 78,
    pdfWeight: 6.0,
    inputKind: 'select',
    options: ADMISSION_OUTCOME_OPTIONS,
  },
  {
    colNum: 23,
    key: 'col23ReceiptIndigence',
    part: 2,
    frLabel: 'N° de reçu/ Indigence',
    enLabel: 'Receipt No.Indigence',
    shortLabel: 'N° Reçu / Ind.',
    headerOrientation: 'horizontal',
    example: 'Receipt No. X / Quittance/reçu N° X',
    enInstruction:
      'Register the number of the Payment receipt for medical interventions and consumables. Or, where appropriate, state whether the patient is indigent.',
    frInstruction:
      "Inscrire le numéro du reçu de paiement des actes médicaux et consommables. Ou le cas échéant, indiquer si le patient est indigent.",
    minWidthPx: 80,
    pdfWeight: 6.2,
    inputKind: 'text',
  },
  {
    colNum: 24,
    key: 'col24Observations',
    part: 2,
    frLabel: 'Observations',
    enLabel: 'Observations',
    shortLabel: 'Observations',
    headerOrientation: 'horizontal',
    singleHeaderLabel: true,
    example: 'Appointments / Rendez-vous',
    enInstruction: 'Note any observation or helpful comments. Example: appointments, instructions, referred, etc.',
    frInstruction: 'Noter toutes observations ou remarques utiles. Exemple : rendez-vous, consignes, référé, etc.',
    minWidthPx: 162,
    pdfWeight: 12.5,
    inputKind: 'text',
  },
];

export const ADMISSION_LEFT_COLUMNS = ADMISSION_REGISTER_COLUMNS.filter((c) => c.part === 1);
export const ADMISSION_RIGHT_COLUMNS = ADMISSION_REGISTER_COLUMNS.filter((c) => c.part === 2);

export function createEmptyAdmissionRow(orderNumber?: number, todayStr?: string): AdmissionRegisterRow {
  return {
    col1Date: todayStr ?? '',
    col2OrderMonth: orderNumber ? String(orderNumber) : '',
    col3Case: '',
    col4Name: '',
    col5Sex: '',
    col6Age: '',
    col7Marital: '',
    col8Pregnant: '',
    col9PatientCode: '',
    col10Occupation: '',
    col11Residence: '',
    col12Contact: '',
    col13History: '',
    col14EntryDate: todayStr ?? '',
    col15EntryDiagnosis: '',
    col16Investigations: '',
    col17ReceivedTreatment: '',
    col18DischargeDate: '',
    col19HospDays: '',
    col20DischargeDiagnosis: '',
    col21RelayTreatment: '',
    col22Future: '',
    col23ReceiptIndigence: '',
    col24Observations: '',
  };
}

export function formatTodayDdMmYyyy(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

function parseFlexibleDate(input: string): Date | null {
  const s = (input || '').trim();
  if (!s) return null;
  // dd/mm/yyyy or dd-mm-yyyy
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(year, month - 1, day);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  // yyyy-mm-dd
  const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    const dt = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

export function computeHospitalisationDays(entryDate: string, dischargeDate: string): string {
  const start = parseFlexibleDate(entryDate);
  const end = parseFlexibleDate(dischargeDate);
  if (!start || !end) return '';
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return '';
  // Official MINSANTE standard (Instruction Col 14/18/19): inclusive day count (e.g. 15/01 -> 20/01 = 6 days)
  return String(diffDays + 1);
}

export interface AdmissionRowValidation {
  dateOrderInvalid: boolean;
  malePregnantConflict: boolean;
  missingCoreFields: string[];
}

export function validateAdmissionRow(row: AdmissionRegisterRow): AdmissionRowValidation {
  const start = parseFlexibleDate(row.col14EntryDate);
  const end = parseFlexibleDate(row.col18DischargeDate);
  const dateOrderInvalid = Boolean(start && end && end.getTime() < start.getTime());
  const malePregnantConflict = row.col5Sex === 'M' && row.col8Pregnant === '1';
  const hasAnyData = Boolean(
    row.col4Name.trim() || row.col15EntryDiagnosis.trim() || row.col1Date.trim(),
  );
  const missingCoreFields: string[] = [];
  if (hasAnyData) {
    if (!row.col1Date.trim()) missingCoreFields.push('Col 1 Date');
    if (!row.col4Name.trim()) missingCoreFields.push('Col 4 Name');
    if (!row.col5Sex.trim()) missingCoreFields.push('Col 5 Sex');
    if (!row.col6Age.trim()) missingCoreFields.push('Col 6 Age');
    if (!row.col15EntryDiagnosis.trim()) missingCoreFields.push('Col 15 Entry Dx');
  }
  return {dateOrderInvalid, malePregnantConflict, missingCoreFields};
}

/**
 * Generates official MINSANTE Col 9 patient code:
 * YYMMDD (birth date) + patient initials + "-" + 1st letter of mother's name (e.g. 130325TC-M)
 */
export function generateMinsantePatientCode(
  dobIsoOrDmy: string,
  fullName: string,
  motherInitial: string,
  childBirthYear?: string,
): string {
  const dt = parseFlexibleDate(dobIsoOrDmy);
  const yy = dt ? String(dt.getFullYear()).slice(-2) : '00';
  const mm = dt ? String(dt.getMonth() + 1).padStart(2, '0') : '00';
  const dd = dt ? String(dt.getDate()).padStart(2, '0') : '00';
  const initials = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const mInit = (motherInitial.trim()[0] ?? 'X').toUpperCase();
  const childExt = childBirthYear?.trim() ? `-${childBirthYear.trim().slice(-2)}` : '';
  return `${yy}${mm}${dd}${initials || 'XX'}-${mInit}${childExt}`;
}

export function buildAdmissionRegisterCsv(rows: AdmissionRegisterRow[]): string {
  const esc = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = ADMISSION_REGISTER_COLUMNS.map(
    (c) => `Col ${c.colNum}: ${c.frLabel} / ${c.enLabel}`,
  );
  const lines = [headers.map(esc).join(',')];
  for (const row of rows) {
    const hasContent = ADMISSION_REGISTER_COLUMNS.some((c) => (row[c.key] ?? '').trim() !== '');
    if (!hasContent) continue;
    lines.push(ADMISSION_REGISTER_COLUMNS.map((c) => esc(row[c.key] ?? '')).join(','));
  }
  return lines.join('\r\n');
}

export interface RegisterExploitationSummary {
  totalRows: number;
  newCases: number;
  oldCases: number;
  pregnantCount: number;
  curedCount: number;
  referredCount: number;
  counterReferredCount: number;
  damaCount: number;
  runAwayCount: number;
  diedCount: number;
  avgStayDays: number | null;
}

export function computeRegisterSummary(rows: AdmissionRegisterRow[]): RegisterExploitationSummary {
  const active = rows.filter(
    (r) =>
      r.col4Name.trim() ||
      r.col1Date.trim() ||
      r.col15EntryDiagnosis.trim() ||
      r.col22Future.trim(),
  );
  let newCases = 0;
  let oldCases = 0;
  let pregnantCount = 0;
  let curedCount = 0;
  let referredCount = 0;
  let counterReferredCount = 0;
  let damaCount = 0;
  let runAwayCount = 0;
  let diedCount = 0;
  let staySum = 0;
  let stayCount = 0;

  for (const r of active) {
    if (r.col3Case === '1') newCases += 1;
    else if (r.col3Case === '2') oldCases += 1;
    if (r.col8Pregnant === '1') pregnantCount += 1;
    const outcome = r.col22Future.toLowerCase();
    if (outcome.includes('guéri') || outcome.includes('cured')) curedCount += 1;
    else if (outcome.includes('contre référé') || outcome.includes('counter referred')) counterReferredCount += 1;
    else if (outcome.includes('référé') || outcome.includes('referred')) referredCount += 1;
    else if (outcome.includes('avis') || outcome.includes('dama') || outcome.includes('against')) damaCount += 1;
    else if (outcome.includes('évadé') || outcome.includes('run')) runAwayCount += 1;
    else if (outcome.includes('décès') || outcome.includes('died')) diedCount += 1;

    const daysNum = Number(String(r.col19HospDays).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(daysNum) && daysNum > 0) {
      staySum += daysNum;
      stayCount += 1;
    }
  }

  return {
    totalRows: active.length,
    newCases,
    oldCases,
    pregnantCount,
    curedCount,
    referredCount,
    counterReferredCount,
    damaCount,
    runAwayCount,
    diedCount,
    avgStayDays: stayCount > 0 ? Math.round((staySum / stayCount) * 10) / 10 : null,
  };
}

/**
 * Computes age formatted per official MINSANTE Col 6 rules:
 * >= 1 year -> "N yrs" ; < 1 year -> "N mos"
 */
export function computeMinsanteAgeFromDob(dob: string): string {
  const dt = parseFlexibleDate(dob);
  if (!dt) return '';
  const now = new Date();
  let years = now.getFullYear() - dt.getFullYear();
  let months = now.getMonth() - dt.getMonth();
  if (now.getDate() < dt.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '';
  if (years >= 1) return `${years} yrs`;
  return `${Math.max(0, months)} mos`;
}

export function normalizeMinsanteSex(sex: string | undefined): '' | 'M' | 'F' {
  const s = (sex ?? '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'm' || s.startsWith('male') || s.startsWith('masc')) return 'M';
  if (s === 'f' || s.startsWith('fem') || s.startsWith('fém')) return 'F';
  return '';
}

function firstNonEmptyString(
  obj: Record<string, unknown>,
  keys: string[],
): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

function formatIsoToDmyIfNeeded(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[3].padStart(2, '0')}/${ymd[2].padStart(2, '0')}/${ymd[1]}`;
  }
  return s;
}

export function isAdmissionRowEmpty(row: AdmissionRegisterRow): boolean {
  return (
    !row.col4Name.trim() &&
    !row.col9PatientCode.trim() &&
    !row.col15EntryDiagnosis.trim() &&
    !row.col17ReceivedTreatment.trim()
  );
}

/**
 * Smartly auto-fills a MINSANTE 24-column Admission Register row from a saved PatientRecord
 * PLUS any already-existing clinical records/documents for that patient in the system.
 * Every auto-filled field remains 100% manually editable by the doctor.
 */
export function buildAdmissionRowFromPatient(
  patient: PatientRecord,
  options: {
    orderNumber: number;
    existingDocuments?: DocumentInstance[];
    existingRow?: Partial<AdmissionRegisterRow>;
  },
): {
  row: AdmissionRegisterRow;
  filledCount: number;
  hadPriorRecords: boolean;
} {
  const today = formatTodayDdMmYyyy();
  const prev = options.existingRow ?? {};
  const docs = options.existingDocuments ?? [];

  const normMrn = (patient.mrn ?? '').trim().toLowerCase();
  const normName = (patient.fullName ?? '').trim().toLowerCase();

  // Find prior clinical documents matching this patient (by MRN or full name)
  const matchingDocs = docs.filter((d) => {
    const dMrn = (d.patientMrn ?? '').trim().toLowerCase();
    const dName = (d.patientName ?? '').trim().toLowerCase();
    if (normMrn && dMrn && dMrn === normMrn) return true;
    if (normName && dName && dName === normName) return true;
    // Also inspect admission_register_rows inside existing register documents
    const regRows = d.formData?.['admission_register_rows'];
    if (Array.isArray(regRows)) {
      return regRows.some((item) => {
        if (!item || typeof item !== 'object') return false;
        const rec = item as Record<string, unknown>;
        const rName = String(rec['col4Name'] ?? '').trim().toLowerCase();
        const rCode = String(rec['col9PatientCode'] ?? '').trim().toLowerCase();
        return (normMrn && rCode === normMrn) || (normName && rName === normName);
      });
    }
    return false;
  });

  // Extract prior register row if the patient was already recorded in an admission register
  let priorRegRow: Partial<AdmissionRegisterRow> = {};
  let entryDx = '';
  let investigations = '';
  let receivedTx = '';
  let dischargeDate = '';
  let dischargeDx = '';
  let relayTx = '';
  let futureOutcome = '';
  let receiptNo = '';
  let observations = '';
  let occupation = '';
  let marital = '';
  let priorHistoryNotes = '';
  let entryDateFromDoc = '';
  let emergencyContact = '';

  for (const doc of matchingDocs) {
    const fd = (doc.formData ?? {}) as Record<string, unknown>;

    // 1. Prior Admission Register row
    const regRows = fd['admission_register_rows'];
    if (Array.isArray(regRows)) {
      for (let i = regRows.length - 1; i >= 0; i -= 1) {
        const item = regRows[i];
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const rName = String(rec['col4Name'] ?? '').trim().toLowerCase();
        const rCode = String(rec['col9PatientCode'] ?? '').trim().toLowerCase();
        if ((normMrn && rCode === normMrn) || (normName && rName === normName)) {
          priorRegRow = {
            col7Marital: String(rec['col7Marital'] ?? '').trim(),
            col8Pregnant: String(rec['col8Pregnant'] ?? '').trim(),
            col9PatientCode: String(rec['col9PatientCode'] ?? '').trim(),
            col10Occupation: String(rec['col10Occupation'] ?? '').trim(),
            col11Residence: String(rec['col11Residence'] ?? '').trim(),
            col12Contact: String(rec['col12Contact'] ?? '').trim(),
            col13History: String(rec['col13History'] ?? '').trim(),
            col14EntryDate: String(rec['col14EntryDate'] ?? '').trim(),
            col15EntryDiagnosis: String(rec['col15EntryDiagnosis'] ?? '').trim(),
            col16Investigations: String(rec['col16Investigations'] ?? '').trim(),
            col17ReceivedTreatment: String(rec['col17ReceivedTreatment'] ?? '').trim(),
            col18DischargeDate: String(rec['col18DischargeDate'] ?? '').trim(),
            col20DischargeDiagnosis: String(rec['col20DischargeDiagnosis'] ?? '').trim(),
            col21RelayTreatment: String(rec['col21RelayTreatment'] ?? '').trim(),
            col22Future: String(rec['col22Future'] ?? '').trim(),
            col23ReceiptIndigence: String(rec['col23ReceiptIndigence'] ?? '').trim(),
            col24Observations: String(rec['col24Observations'] ?? '').trim(),
          };
          break;
        }
      }
    }

    // 2. General clinical forms (Admission Notes, Labs, Rx, Discharge Summaries, Billing)
    if (!entryDx) {
      entryDx = firstNonEmptyString(fd, [
        'admitting_diagnosis',
        'admission_diagnosis',
        'primary_diagnosis',
        'working_diagnosis',
        'diagnosis',
        'clinical_impression',
        'chief_complaint',
      ]);
    }
    if (!dischargeDx) {
      dischargeDx = firstNonEmptyString(fd, [
        'discharge_diagnosis',
        'final_diagnosis',
      ]);
    }
    if (!investigations) {
      const labRows = fd['lab_results'];
      if (Array.isArray(labRows)) {
        const names = (labRows as LabResultRow[])
          .map((l) => (l?.testName ?? '').trim())
          .filter(Boolean);
        if (names.length > 0) investigations = names.slice(0, 6).join(', ');
      }
      if (!investigations) {
        investigations = firstNonEmptyString(fd, [
          'investigations',
          'tests_ordered',
          'lab_orders',
          'diagnostic_studies',
        ]);
      }
    }
    if (!receivedTx) {
      const medRows = fd['medications'];
      if (Array.isArray(medRows)) {
        const meds = (medRows as MedicationRow[])
          .map((m) => [m?.medication, m?.dose].filter(Boolean).join(' ').trim())
          .filter(Boolean);
        if (meds.length > 0) receivedTx = meds.slice(0, 5).join(', ');
      }
      if (!receivedTx) {
        receivedTx = firstNonEmptyString(fd, [
          'treatment_plan',
          'received_treatment',
          'inpatient_treatment',
          'medications_administered',
        ]);
      }
    }
    if (!relayTx) {
      relayTx = firstNonEmptyString(fd, [
        'discharge_medications',
        'relay_treatment',
        'take_home_medications',
        'follow_up_medications',
      ]);
    }
    if (!entryDateFromDoc) {
      entryDateFromDoc = formatIsoToDmyIfNeeded(
        firstNonEmptyString(fd, ['admission_date', 'date_of_admission', 'entry_date']),
      );
    }
    if (!dischargeDate) {
      dischargeDate = formatIsoToDmyIfNeeded(
        firstNonEmptyString(fd, ['discharge_date', 'date_of_discharge']),
      );
    }
    if (!occupation) {
      occupation = firstNonEmptyString(fd, ['occupation', 'profession']);
    }
    if (!marital) {
      marital = firstNonEmptyString(fd, ['marital_status', 'statut_matrimonial']);
    }
    if (!receiptNo) {
      receiptNo = firstNonEmptyString(fd, ['receipt_number', 'invoice_number', 'billing_ref']);
    }
    if (!emergencyContact) {
      emergencyContact = firstNonEmptyString(fd, [
        'emergency_contact',
        'next_of_kin_phone',
        'nok_contact',
      ]);
    }
    if (!priorHistoryNotes) {
      priorHistoryNotes = firstNonEmptyString(fd, [
        'past_medical_history',
        'medical_history',
        'comorbidities',
      ]);
    }
    if (!observations) {
      observations = firstNonEmptyString(fd, [
        'follow_up_instructions',
        'discharge_instructions',
        'clinical_notes',
        'remarks',
      ]);
    }
  }

  const sex = normalizeMinsanteSex(patient.sex);
  const age = computeMinsanteAgeFromDob(patient.dateOfBirth);
  const hadPriorRecords = matchingDocs.length > 0;

  // Build Col 13 Past History from patient's saved allergies, blood group, clinical notes & prior docs
  const historyParts: string[] = [];
  if (patient.allergies && patient.allergies.trim() && !/^none|nkda$/i.test(patient.allergies.trim())) {
    historyParts.push(`Allergies: ${patient.allergies.trim()}`);
  }
  if (patient.bloodGroup && patient.bloodGroup.trim()) {
    historyParts.push(`Blood: ${patient.bloodGroup.trim()}`);
  }
  if (patient.notes && patient.notes.trim()) {
    historyParts.push(patient.notes.trim());
  }
  if (priorHistoryNotes && !historyParts.some((h) => h.toLowerCase().includes(priorHistoryNotes.toLowerCase()))) {
    historyParts.push(priorHistoryNotes);
  }
  const combinedHistory = historyParts.join(' · ') || priorRegRow.col13History || '';

  // Build Col 12 Contact from patient's phone + saved emergency contact if available
  const combinedEmergency = patient.emergencyContact?.trim() || emergencyContact;
  const contactParts = [patient.phone?.trim(), combinedEmergency].filter(Boolean);
  const combinedContact = contactParts.join(' / ') || priorRegRow.col12Contact || '';

  // Infer Col 8 Pregnant: Male -> '2' (Not Pregnant); Female -> check prior row or notes
  let pregnant = priorRegRow.col8Pregnant || prev.col8Pregnant || '';
  if (sex === 'M') {
    pregnant = '2';
  } else if (sex === 'F' && !pregnant) {
    const notesCombined = `${patient.notes ?? ''} ${entryDx}`.toLowerCase();
    if (/pregnan|enceinte|pre-?eclampsia|gravid|obstet|gestation/.test(notesCombined)) {
      pregnant = '1';
    }
  }

  // Col 9 Patient Code: prefer prior register code or hospital MRN, else compute MINSANTE YYMMDD+Initials-MotherInitial
  const motherInit = patient.motherInitial?.trim() || 'X';
  const patientCode =
    priorRegRow.col9PatientCode ||
    (patient.mrn?.trim()
      ? patient.mrn.trim()
      : patient.dateOfBirth
        ? generateMinsantePatientCode(patient.dateOfBirth, patient.fullName, motherInit)
        : '');

  const finalEntryDate =
    prev.col14EntryDate?.trim() || priorRegRow.col14EntryDate || entryDateFromDoc || today;
  const finalDischargeDate =
    prev.col18DischargeDate?.trim() || priorRegRow.col18DischargeDate || dischargeDate || '';
  const computedDays =
    finalEntryDate && finalDischargeDate
      ? computeHospitalisationDays(finalEntryDate, finalDischargeDate)
      : prev.col19HospDays?.trim() || '';

  const row: AdmissionRegisterRow = {
    col1Date: prev.col1Date?.trim() || today,
    col2OrderMonth: prev.col2OrderMonth?.trim() || String(options.orderNumber),
    col3Case: prev.col3Case?.trim() || (hadPriorRecords ? '2' : '1'),
    col4Name: patient.fullName.trim(),
    col5Sex: sex || prev.col5Sex || '',
    col6Age: age || prev.col6Age || '',
    col7Marital:
      prev.col7Marital?.trim() ||
      patient.maritalStatus?.trim() ||
      priorRegRow.col7Marital ||
      marital ||
      '',
    col8Pregnant: pregnant,
    col9PatientCode: patientCode,
    col10Occupation:
      prev.col10Occupation?.trim() ||
      patient.occupation?.trim() ||
      priorRegRow.col10Occupation ||
      occupation ||
      '',
    col11Residence: patient.address?.trim() || priorRegRow.col11Residence || prev.col11Residence || '',
    col12Contact: combinedContact || prev.col12Contact || '',
    col13History: combinedHistory || prev.col13History || '',
    col14EntryDate: finalEntryDate,
    col15EntryDiagnosis:
      prev.col15EntryDiagnosis?.trim() || priorRegRow.col15EntryDiagnosis || entryDx || '',
    col16Investigations:
      prev.col16Investigations?.trim() || priorRegRow.col16Investigations || investigations || '',
    col17ReceivedTreatment:
      prev.col17ReceivedTreatment?.trim() || priorRegRow.col17ReceivedTreatment || receivedTx || '',
    col18DischargeDate: finalDischargeDate,
    col19HospDays: computedDays,
    col20DischargeDiagnosis:
      prev.col20DischargeDiagnosis?.trim() || priorRegRow.col20DischargeDiagnosis || dischargeDx || '',
    col21RelayTreatment:
      prev.col21RelayTreatment?.trim() || priorRegRow.col21RelayTreatment || relayTx || '',
    col22Future: prev.col22Future?.trim() || priorRegRow.col22Future || futureOutcome || '',
    col23ReceiptIndigence:
      prev.col23ReceiptIndigence?.trim() ||
      patient.indigenceStatus?.trim() ||
      priorRegRow.col23ReceiptIndigence ||
      receiptNo ||
      '',
    col24Observations:
      prev.col24Observations?.trim() ||
      priorRegRow.col24Observations ||
      observations ||
      (patient.wardUnit
        ? `Ward: ${patient.wardUnit}${patient.bedLabel ? ` · Bed ${patient.bedLabel}` : ''}`
        : ''),
  };

  const filledCount = ADMISSION_REGISTER_COLUMNS.filter((c) => Boolean(row[c.key]?.trim())).length;
  return {row, filledCount, hadPriorRecords};
}

/**
 * Computes the next sequential Col 2 Monthly Order Number across BOTH saved
 * NURS-REG-HOSP-01 register volumes AND current in-progress rows.
 * Resets automatically to 1 on the 1st of a new month (per MINSANTE rules).
 */
export function computeNextMonthlyOrderNumber(
  documents: DocumentInstance[],
  localRows: AdmissionRegisterRow[] = [],
  targetDateStr?: string,
): number {
  const refDate = (targetDateStr ? parseFlexibleDate(targetDateStr) : null) ?? new Date();
  const targetMonth = refDate.getMonth();
  const targetYear = refDate.getFullYear();

  let maxOrder = 0;

  const inspectRow = (row: Partial<AdmissionRegisterRow>) => {
    const order = parseInt(String(row.col2OrderMonth ?? ''), 10);
    if (!Number.isFinite(order) || order <= 0) return;
    const rowDate = parseFlexibleDate(String(row.col1Date ?? ''));
    if (rowDate && rowDate.getFullYear() === targetYear && rowDate.getMonth() === targetMonth) {
      if (order > maxOrder) maxOrder = order;
    }
  };

  for (const doc of documents) {
    if (doc.status === 'VOID') continue;
    const rows = doc.formData?.['admission_register_rows'];
    if (!Array.isArray(rows)) continue;
    for (const item of rows) {
      if (item && typeof item === 'object') {
        inspectRow(item as Partial<AdmissionRegisterRow>);
      }
    }
  }

  for (const row of localRows) {
    inspectRow(row);
  }

  return maxOrder + 1;
}

