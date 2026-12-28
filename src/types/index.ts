export type Role = 'SUPER_ADMIN' | 'FAMILY_ADMIN' | 'SECTOR_ADMIN' | 'MEMBER';

export type HibretRole =
  | 'CHAIRPERSON'
  | 'VICE_CHAIRPERSON'
  | 'COORDINATOR'
  | 'NEWS_COMMITTEE_MEMBER'
  | 'FAMILY_CHAIR'
  | 'MEMBER';

export type CoordinatorSectorId = 'politics' | 'organization' | 'finance';

export type NewsCommitteeId =
  | 'politics_news'
  | 'organization_news'
  | 'finance_news';

export type FamilyId = 1 | 2 | 3 | 4;

export type LoginTargetType = 'oversight' | 'sector' | 'family';

export type LoginTargetKey =
  | 'chairperson'
  | 'vice_chairperson'
  | 'politics'
  | 'organization'
  | 'finance'
  | 'hidasse'
  | 'birhan'
  | 'abirhot'
  | 'bekur_lij';

export type Sector = 'Politics' | 'Organization' | 'Finance';

export type Language = 'AM' | 'OM' | 'EN';

export type Theme = 'light' | 'dark';

export type SecurityLevel = 'Public' | 'Protected';

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';

export type StewardStage =
  | 'NONE'
  | 'PENDING_FAMILY'
  | 'PENDING_SECTOR'
  | 'PENDING_SUPER'
  | 'APPROVED'
  | 'REJECTED';

export interface HibretAccount {
  id: string;
  fullNameAm: string;
  role: HibretRole;
  sectorId?: CoordinatorSectorId;
  committeeId?: NewsCommitteeId;
  familyId?: FamilyId;
  memberId?: string;
  hasHibretOversight?: boolean;
  hasPassword: boolean;
  phone?: string;
  occupationAm?: string;
  personalPlan?: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface LoginDirectoryAccount {
  id: string;
  fullNameAm: string;
  role: HibretRole;
  sectorId?: CoordinatorSectorId;
  committeeId?: NewsCommitteeId;
  familyId?: FamilyId;
  hasHibretOversight?: boolean;
  hasPassword: boolean;
  occupationAm?: string;
}

export interface HibretFamilyMeta {
  id: FamilyId;
  nameAm: string;
  chairpersonAm: string;
  chairpersonPhone: string;
  meetingDayAm: string;
  meetingTimeAm: string;
  meetingPlaceAm: string;
}

export interface HibretSectorMeta {
  id: CoordinatorSectorId;
  nameAm: string;
  coordinatorAm: string;
  descriptionAm: string;
  committeeId: NewsCommitteeId;
  committeeNameAm: string;
  hasOfficialForms?: boolean;
  hasCommitteesRegistry?: boolean;
}

export interface HibretNewsCommitteeMeta {
  id: NewsCommitteeId;
  sectorId: CoordinatorSectorId;
  nameAm: string;
  descriptionAm: string;
}

export type HibretNewsCategory =
  | 'ዜና እና ኩነት'
  | 'ጥሪዎች እና ግንኙነት'
  | 'የተሰሩ ሥራዎች'
  | 'ማስታወቂያ';

export interface HibretNewsPost {
  id: string;
  titleAm: string;
  category: HibretNewsCategory;
  summaryAm: string;
  contentAm: string;
  authorName: string;
  publishedDate: string;
  imageUrl?: string;
  featured?: boolean;
  publishedToPublic: boolean;
  committeeId?: NewsCommitteeId;
}

export interface CallAnnouncement {
  id: string;
  titleAm: string;
  callTypeAm: string;
  eventDate: string;
  eventTimeAm: string;
  locationAm: string;
  targetAudienceAm: string;
  detailsAm: string;
  issuedBy: string;
  publishedDate: string;
  publishedToPublic: boolean;
}

export type MainDocumentCategory =
  | 'ዕቅዶች'
  | 'ኮንፈረንሶች'
  | 'ቃለ-ጉባኤዎች'
  | 'ሪፖርቶች'
  | 'መመሪያዎችና ልሳናት'
  | 'ግብረ-መልሶች';

export interface HibretDocument {
  id: string;
  docCode: string;
  titleAm: string;
  category: MainDocumentCategory;
  scope: 'MAIN' | 'SECTOR' | 'FAMILY' | 'COMMITTEE';
  sectorId?: CoordinatorSectorId;
  committeeId?: NewsCommitteeId;
  familyId?: FamilyId;
  date: string;
  submittedBy: string;
  summaryAm: string;
  fileUrl?: string;
  fileName?: string;
  status: 'PENDING' | 'APPROVED';
  isPublic?: boolean;
  approvedBy?: string;
  approvedDate?: string;
}

export type SectorTaskStatus = 'በመጠባበቅ ላይ' | 'በሂደት ላይ' | 'ተጠናቋል';

export interface SectorTask {
  id: string;
  sectorId: CoordinatorSectorId;
  titleAm: string;
  descriptionAm: string;
  dueDate: string;
  assignedToAm: string;
  status: SectorTaskStatus;
}

export interface NewsCommitteeNote {
  id: string;
  committeeId: NewsCommitteeId;
  titleAm: string;
  contentAm: string;
  authorId: string;
  authorName: string;
  status: 'ረቂቅ' | 'ለማጽደቅ የተላከ' | 'የጸደቀ';
  createdAt: string;
}

export interface CommitteeMemberEntry {
  id: string;
  fullNameAm: string;
  roleAm: string;
  phone: string;
}

export interface CommitteeRegistryItem {
  id: string;
  committeeNameAm: string;
  purposeAm: string;
  members: CommitteeMemberEntry[];
  notesAm: string;
  updatedAt: string;
  recordedBy: string;
}

export interface FamilyActivity {
  id: string;
  familyId: FamilyId;
  titleAm: string;
  activityTypeAm: string;
  date: string;
  locationAm: string;
  attendeesCount: number;
  notesAm: string;
  recordedBy: string;
}

export type ExperienceMediaCategory =
  | 'በጎ አድራጎት'
  | 'ኮንፈረንሶች'
  | 'የቤተሰብ ውይይት'
  | 'አረንጓዴ አሻራ';

export interface ExperienceMediaItem {
  id: string;
  titleAm: string;
  mediaType: 'photo' | 'video';
  category: ExperienceMediaCategory;
  date: string;
  authorName: string;
  captionAm: string;
  url: string;
}


export interface FamilyMeetingMinute {
  id: string;
  familyId: FamilyId;
  slot: number; // 1-12
  meetingDate: string;
  discussionTopic: string;
  attendanceNotes: string;
  compositionNotes: string;
  fileUrl: string;
  fileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
  sha256: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedByRole: HibretRole;
  uploadedAt: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedByRole?: HibretRole;
  reviewedAt?: string;
  isSecured: boolean;
  status: 'draft' | 'secured';
}

export interface FamilyContributionSlot {
  id: string;
  familyId: FamilyId;
  slot: number; // 1-2
  titleAm: string;
  notesAm: string;
  fileUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  sha256?: string;
  uploadedById?: string;
  uploadedByName?: string;
  uploadedByRole?: HibretRole;
  uploadedAt?: string;
}
// Official Forms 1 to 8 for Organization Sector
export interface FormApprovalStatus {
  approved: boolean;
  approvedBy?: string;
  approvedDate?: string;
}

export interface FormRowApprovalFields {
  rowStatus?: 'PENDING' | 'APPROVED';
  approvedBy?: string;
  approvedDate?: string;
}

export interface Form1Row extends FormRowApprovalFields {
  id: string;
  fullName: string;
  gender: 'ወ' | 'ሴ';
  ethnicity: string;
  educationLevelAndType: string;
  workplace: string;
  responsibility: string;
  salary: string;
  address: string;
  phone: string;
}

export interface Form2Row extends FormRowApprovalFields {
  id: string;
  fullName: string;
  gender: 'ወ' | 'ሴ';
  ethnicity: string;
  educationLevel: string;
  workplace: string;
  assignedFamily: string;
  recruitedDate: string;
  phone: string;
}

export interface Form3Row extends FormRowApprovalFields {
  id: string;
  fullName: string;
  gender: 'ወ' | 'ሴ';
  ethnicity: string;
  educationLevelAndType: string;
  workplaceAndRole: string;
  strengths: string;
  weaknesses: string;
  decision: string;
  decisionDate: string;
}

export interface Form4Row extends FormRowApprovalFields {
  id: string;
  index: string;
  name: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  gender: string;
  ethnicity: string;
  educationLevel: string;
  educationType: string;
  workplace: string;
  responsibility: string;
  salary: string;
  partyFeeBirr: string;
  partyFeePercent: string;
  membershipYear: string;
}

export interface Form5Row extends FormRowApprovalFields {
  id: string;
  leaderFullName: string;
  unionResponsibility: string;
  phone: string;
  ethnicity: string;
  meetingDayAndTime: string;
}

export interface Form6Row extends FormRowApprovalFields {
  id: string;
  fullName: string;
  familyName: string;
  gender: 'ወ' | 'ሴ';
  ethnicity: string;
  membershipYear: string;
  memberStatus: 'ሙሉ አባል' | 'ዕጩ አባል';
  orgResponsibility: string;
  paymentDisplay: string;
  phone: string;
}

export interface Form7Row extends FormRowApprovalFields {
  id: string;
  familyName: string;
  forumType: string;
  heldDate: string;
  expectedCount: number;
  attendedCount: number;
}

export interface Form8Row extends FormRowApprovalFields {
  id: string;
  targetScope: string;
  followUpTopic: string;
  date: string;
  responsiblePerson: string;
  feedbackSummary: string;
  status: 'ተጠናቋል' | 'በሂደት ላይ' | 'ክትትል ያስፈልጋል';
}

export interface MemberProfile {
  id: string;
  memberCode: string;
  nameEn: string;
  nameAm: string;
  nameOm?: string;
  email: string;
  phone: string;
  role: Role;
  familyId: FamilyId;
  sector: Sector;
  occupationEn: string;
  occupationAm: string;
  occupationOm?: string;
  joinedDate: string;
  monthlyContributionBirr: number;
  status: 'Active' | 'Inactive';
  stewardStatus: StewardStage;
  avatarUrl?: string;
  personalPlan?: string;
  gender?: 'ሴ' | 'ወ';
  ethnicityAm?: string;
  orgResponsibilityAm?: string;
  isForm5UnionMember?: boolean;
  form5Order?: number;
  form5RoleAm?: string;
  form5RoleOm?: string;
  form5RoleEn?: string;
}
