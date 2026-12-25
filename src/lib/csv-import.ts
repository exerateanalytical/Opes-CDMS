export interface ParsedPatientRow {
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  sex: string;
  phone: string;
  address: string;
  bloodGroup: string;
  allergies: string;
  wardUnit: string;
  bedLabel: string;
  maritalStatus: string;
  occupation: string;
  emergencyContact: string;
  motherInitial: string;
  indigenceStatus: string;
  notes: string;
  valid: boolean;
  error?: string;
}


function parseCsvLines(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}


export function parsePatientsCsv(rawText: string): ParsedPatientRow[] {
  const rows = parseCsvLines(rawText);
  if (rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeader);
  const idx = (candidates: string[]) => headers.findIndex((h) => candidates.includes(h));

  const mrnIdx = idx(['mrn', 'patientmrn', 'medicalrecordnumber']);
  const nameIdx = idx(['fullname', 'name', 'patientname']);
  const dobIdx = idx(['dateofbirth', 'dob', 'birthdate']);
  const sexIdx = idx(['sex', 'gender']);
  const phoneIdx = idx(['phone', 'telephone', 'mobile']);
  const addrIdx = idx(['address', 'location']);
  const bloodIdx = idx(['bloodgroup', 'bloodtype', 'blood']);
  const allergyIdx = idx(['allergies', 'allergy']);
  const wardIdx = idx(['wardunit', 'ward', 'service', 'unit']);
  const bedIdx = idx(['bedlabel', 'bed', 'lit']);
  const maritalIdx = idx(['maritalstatus', 'marital', 'statutmatrimonial', 'etatcivil']);
  const occupationIdx = idx(['occupation', 'profession', 'job']);
  const emergencyIdx = idx(['emergencycontact', 'nextofkin', 'nok', 'personneaprevenir']);
  const motherIdx = idx(['motherinitial', 'mothersinitial', 'initialemere']);
  const indigenceIdx = idx(['indigencestatus', 'indigence', 'receipt', 'recu']);
  const notesIdx = idx(['notes', 'note', 'remarks']);

  return rows.slice(1).map((cols) => {
    const get = (i: number) => (i >= 0 ? (cols[i] ?? '').trim() : '');
    const mrn = get(mrnIdx).toUpperCase();
    const fullName = get(nameIdx);
    const valid = mrn.length >= 2 && fullName.length >= 1;
    return {
      mrn,
      fullName,
      dateOfBirth: get(dobIdx),
      sex: get(sexIdx),
      phone: get(phoneIdx),
      address: get(addrIdx),
      bloodGroup: get(bloodIdx),
      allergies: get(allergyIdx),
      wardUnit: get(wardIdx) || 'General Ward',
      bedLabel: get(bedIdx),
      maritalStatus: get(maritalIdx),
      occupation: get(occupationIdx),
      emergencyContact: get(emergencyIdx),
      motherInitial: get(motherIdx).slice(0, 2).toUpperCase(),
      indigenceStatus: get(indigenceIdx),
      notes: get(notesIdx),
      valid,
      error: valid ? undefined : 'Requires MRN and Full Name columns.',
    };
  });
}


function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPatientsCsvTemplate() {
  triggerDownload(
    'opes-patients-import-template.csv',
    [
      'mrn,fullName,dateOfBirth,sex,bloodGroup,phone,emergencyContact,allergies,address,wardUnit,bedLabel,maritalStatus,occupation,motherInitial,indigenceStatus,notes',
      'MRN-901001,Clara Bennett,1978-04-12,Female,A+,+237-677-0142,John Bennett +237-699-0111,Penicillin,Melen,Inpatient Medical Ward,Bed 2A,MM,Teacher,E,Standard,Hypertension history',
      'MRN-901002,David Okafor,1962-11-03,Male,O+,+237-655-0198,Grace Okafor +237-691-0222,NKDA,Biyem-Assi,Surgical Ward,Bed 4B,CE/S,Trader,M,Indigent,Post-op day 1 monitoring',
    ].join('\n'),
  );
}


