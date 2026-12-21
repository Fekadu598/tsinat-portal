import type { LoginTargetKey, LoginTargetType } from '../../types';

export type AccessCategory =
  | 'CHAIRPERSON'
  | 'VICE_CHAIRPERSON'
  | 'COORDINATOR'
  | 'FAMILY_CHAIR';

export type LoginGroupId = 'hibret' | 'sectors' | 'families';

interface TargetOptionBase {
  key: string;
  labelKey: string;
  passcodeLabelKey: string;
  targetType: LoginTargetType;
  targetKey: LoginTargetKey;
}

export type TargetOption =
  | (TargetOptionBase & {
      category: 'CHAIRPERSON' | 'VICE_CHAIRPERSON';
    })
  | (TargetOptionBase & {
      category: 'COORDINATOR';
      sectorId: 'politics' | 'organization' | 'finance';
    })
  | (TargetOptionBase & {
      category: 'FAMILY_CHAIR';
      familyId: 1 | 2 | 3 | 4;
    });

/**
 * Every visible Login Panel string lives in the centralized dictionaries.
 * These values are dictionary keys, not display text.
 */
export const LOGIN_TEXT = {
  login: 'መግቢያ',
  brand: 'ጽናት ሕብረት',
  office: 'ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት',
  close: 'ዝጋ',
  selectTarget: 'የመግቢያ ዒላማ ይምረጡ',
  selected: 'የተመረጠው',
  enterPasscode: 'የይለፍ ቃል ያስገቡ',
  confirmPasscode: 'የይለፍ ቃል ያረጋግጡ',
  show: 'አሳይ',
  hide: 'ደብቅ',
  signIn: 'ግባ',
  signingIn: 'በመግባት ላይ...',
  initialSetupTitle: 'የዋና ሰብሳቢ መጀመሪያ ማዋቀር',
  initialSetupIntro: 'የዋና ሰብሳቢ የመጀመሪያ የይለፍ ቃል ያዘጋጁ።',
  newPassword: 'አዲስ የይለፍ ቃል (ቢያንስ 6 ቁምፊ)',
  setupSubmitting: 'በማዘጋጀት ላይ...',
  setupSubmit: 'አዘጋጅ እና ግባ',
  errorPasswordLength: 'የይለፍ ቃል ቢያንስ 6 ቁምፊ መሆን አለበት።',
  errorPasswordMismatch: 'የይለፍ ቃሎቹ አይዛመዱም።',
  errorSelectTarget: 'እባክዎ የመግቢያ ዒላማ ይምረጡ።',
  errorEnterPasscode: 'እባክዎ የይለፍ ቃል ያስገቡ።',
  errorNoAccount: 'ለተመረጠው ዒላማ መለያ አልተገኘም።',
} as const;

export const LOGIN_GROUPS: Array<{
  id: LoginGroupId;
  labelKey: string;
  options: TargetOption[];
}> = [
  {
    id: 'hibret',
    labelKey: 'ሕብረት',
    options: [
      {
        key: 'chair',
        labelKey: 'ዋና ሰብሳቢ',
        passcodeLabelKey: 'የዋና ሰብሳቢ የይለፍ ቃል',
        targetType: 'oversight',
        targetKey: 'chairperson',
        category: 'CHAIRPERSON',
      },
      {
        key: 'vchair',
        labelKey: 'ምክትል ሰብሳቢ',
        passcodeLabelKey: 'የምክትል ሰብሳቢ የይለፍ ቃል',
        targetType: 'oversight',
        targetKey: 'vice_chairperson',
        category: 'VICE_CHAIRPERSON',
      },
    ],
  },
  {
    id: 'sectors',
    labelKey: 'ዘርፎች',
    options: [
      {
        key: 'sec-politics',
        labelKey: 'ፖለቲካ ዘርፍ',
        passcodeLabelKey: 'የፖለቲካ ዘርፍ የይለፍ ቃል',
        targetType: 'sector',
        targetKey: 'politics',
        category: 'COORDINATOR',
        sectorId: 'politics',
      },
      {
        key: 'sec-organization',
        labelKey: 'አደረጃጀት ዘርፍ',
        passcodeLabelKey: 'የአደረጃጀት ዘርፍ የይለፍ ቃል',
        targetType: 'sector',
        targetKey: 'organization',
        category: 'COORDINATOR',
        sectorId: 'organization',
      },
      {
        key: 'sec-finance',
        labelKey: 'ፋይናንስ ዘርፍ',
        passcodeLabelKey: 'የፋይናንስ ዘርፍ የይለፍ ቃል',
        targetType: 'sector',
        targetKey: 'finance',
        category: 'COORDINATOR',
        sectorId: 'finance',
      },
    ],
  },
  {
    id: 'families',
    labelKey: 'ቤተሰቦች',
    options: [
      {
        key: 'fam-1',
        labelKey: 'ሕዳሴ ቤተሰብ',
        passcodeLabelKey: 'የሕዳሴ ቤተሰብ የይለፍ ቃል',
        targetType: 'family',
        targetKey: 'hidasse',
        category: 'FAMILY_CHAIR',
        familyId: 1,
      },
      {
        key: 'fam-2',
        labelKey: 'ብርሃን ቤተሰብ',
        passcodeLabelKey: 'የብርሃን ቤተሰብ የይለፍ ቃል',
        targetType: 'family',
        targetKey: 'birhan',
        category: 'FAMILY_CHAIR',
        familyId: 2,
      },
      {
        key: 'fam-3',
        labelKey: 'አብርሆት ቤተሰብ',
        passcodeLabelKey: 'የአብርሆት ቤተሰብ የይለፍ ቃል',
        targetType: 'family',
        targetKey: 'abirhot',
        category: 'FAMILY_CHAIR',
        familyId: 3,
      },
      {
        key: 'fam-4',
        labelKey: 'የበኩር ልጅ ቤተሰብ',
        passcodeLabelKey: 'የበኩር ልጅ ቤተሰብ የይለፍ ቃል',
        targetType: 'family',
        targetKey: 'bekur_lij',
        category: 'FAMILY_CHAIR',
        familyId: 4,
      },
    ],
  },
];
