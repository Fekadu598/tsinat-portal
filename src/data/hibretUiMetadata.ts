import type {
  CoordinatorSectorId,
  FamilyId,
  HibretFamilyMeta,
  HibretNewsCommitteeMeta,
  HibretRole,
  HibretSectorMeta,
  NewsCommitteeId,
} from '../types';

export const HIBRET_FAMILIES_META: HibretFamilyMeta[] = [
  { id: 1, nameAm: 'ሕዳሴ ቤተሰብ', chairpersonAm: 'አየኋት ተስፋዬ ሰውአገኘው', chairpersonPhone: '+251-962775415', meetingDayAm: '', meetingTimeAm: '', meetingPlaceAm: '' },
  { id: 2, nameAm: 'ብርሃን ቤተሰብ', chairpersonAm: 'ጌትነት ጉዲሳ ጎንፋ', chairpersonPhone: '+251-952478899', meetingDayAm: '', meetingTimeAm: '', meetingPlaceAm: '' },
  { id: 3, nameAm: 'አብርሆት ቤተሰብ', chairpersonAm: 'ብርሃን አዲስ ቢተው', chairpersonPhone: '+251-911050363', meetingDayAm: '', meetingTimeAm: '', meetingPlaceAm: '' },
  { id: 4, nameAm: 'የበኩር ልጅ ቤተሰብ', chairpersonAm: 'ላቀው ሙሉጌታ ኪ/ማርያም', chairpersonPhone: '+251-913192495', meetingDayAm: '', meetingTimeAm: '', meetingPlaceAm: '' },
];

/** Families that have the "የቤተሰብ ውይይት" discussion storage section. */
export const FAMILIES_WITH_DISCUSSIONS: readonly FamilyId[] = [2, 3, 4];

/** Families with the "የቤተሰብ እጅት ማስቀመጫ ቦታዎች" section (ሕዳሴ only). */
export const FAMILIES_WITH_CONTRIBUTION_SLOTS: readonly FamilyId[] = [1];
/** Slot numbers for family contribution storage (1-2). */
export const CONTRIBUTION_SLOT_NUMBERS: readonly number[] = [1, 2];

export function hasFamilyDiscussionSection(familyId: FamilyId | number): boolean {
  return FAMILIES_WITH_DISCUSSIONS.includes(Number(familyId) as FamilyId);
}

export function hasFamilyContributionSection(familyId: FamilyId | number): boolean {
  return FAMILIES_WITH_CONTRIBUTION_SLOTS.includes(Number(familyId) as FamilyId);
}

export const HIBRET_SECTORS_META: HibretSectorMeta[] = [
  {
    id: 'politics',
    nameAm: 'የፖለቲካ ሥራዎች ዘርፍ',
    coordinatorAm: 'የዘርፉ አስተባባሪ',
    descriptionAm:
      'የርዕዮተ ዓለም ሥልጠና፣ የወቅታዊ ጉዳዮች ውይይት መድረኮች እና የፖለቲካ ዘርፍ የዜና ኮሚቴ ሥራዎች።',
    committeeId: 'politics_news',
    committeeNameAm: 'የፖለቲካ ዘርፍ የዜና ኮሚቴ',
  },
  {
    id: 'organization',
    nameAm: 'የአደረጃጀት ሥራዎች ዘርፍ',
    coordinatorAm: 'የዘርፉ አስተባባሪ',
    descriptionAm:
      'የአባላትና ደጋፊዎች ምልመላ፣ ኦፊሴላዊ ቅጾች (ቅጽ 1 እስከ ቅጽ 8) እና ከቤተሰቦች የቀረቡ የአደረጃጀት ሪፖርቶች።',
    committeeId: 'organization_news',
    committeeNameAm: 'የአደረጃጀት ዘርፍ የዜና ኮሚቴ',
    hasOfficialForms: true,
  },
  {
    id: 'finance',
    nameAm: 'የፋይናንስ ሥራዎች ዘርፍ',
    coordinatorAm: 'የዘርፉ አስተባባሪ',
    descriptionAm:
      'የፋይናንስ እንቅስቃሴዎች፣ የአባላት ወርሃዊ ክፍያ ዝርዝር፣ የ4ቱ ቤተሰቦች ድምር እና የኮሚቴዎች መዝገብ።',
    committeeId: 'finance_news',
    committeeNameAm: 'የፋይናንስ ዘርፍ የዜና ኮሚቴ',
    hasCommitteesRegistry: true,
  },
];

export const HIBRET_NEWS_COMMITTEES_META: HibretNewsCommitteeMeta[] = [
  {
    id: 'politics_news',
    sectorId: 'politics',
    nameAm: 'የፖለቲካ ዘርፍ የዜና ኮሚቴ',
    descriptionAm:
      'የፖለቲካ ሥራዎችን፣ ወቅታዊ ውይይቶችንና የሕብረት መልዕክቶችን የሚያሰናዳ ኮሚቴ።',
  },
  {
    id: 'organization_news',
    sectorId: 'organization',
    nameAm: 'የአደረጃጀት ዘርፍ የዜና ኮሚቴ',
    descriptionAm:
      'የአደረጃጀት ሥራዎችን፣ የቤተሰብ እንቅስቃሴዎችንና የተሞክሮ ዘገባዎችን የሚያሰናዳ ኮሚቴ።',
  },
  {
    id: 'finance_news',
    sectorId: 'finance',
    nameAm: 'የፋይናንስ ዘርፍ የዜና ኮሚቴ',
    descriptionAm:
      'የፋይናንስ፣ የመዋጮ እና የልማት ኮሚቴዎችን መረጃና ዘገባዎች የሚያሰናዳ ኮሚቴ።',
  },
];

export function getHibretRoleLabelAm(
  role: HibretRole,
  sectorId?: CoordinatorSectorId,
  committeeId?: NewsCommitteeId,
  familyId?: FamilyId
): string {
  if (role === 'CHAIRPERSON') return 'የሕብረት ዋና ሰብሳቢ';
  if (role === 'VICE_CHAIRPERSON') return 'የሕብረት ምክትል ሰብሳቢ';
  if (role === 'COORDINATOR') {
    const sector = HIBRET_SECTORS_META.find((item) => item.id === sectorId);
    return sector?.nameAm ?? 'የዘርፍ ገጽ';
  }
  if (role === 'NEWS_COMMITTEE_MEMBER') {
    const committee = HIBRET_NEWS_COMMITTEES_META.find(
      (item) => item.id === committeeId
    );
    return committee ? `${committee.nameAm} አባል` : 'የዜና ኮሚቴ አባል';
  }
  const family = HIBRET_FAMILIES_META.find((item) => item.id === familyId);
  if (role === 'MEMBER') {
    return family ? `${family.nameAm} አባል` : 'የሕብረት አባል';
  }
  return family ? `${family.nameAm} ሰብሳቢ` : 'የቤተሰብ ሰብሳቢ';
}
