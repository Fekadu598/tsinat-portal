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

export interface ServerAccountRecord {
  id: string;
  fullNameAm: string;
  role: HibretRole;
  sectorId?: CoordinatorSectorId;
  committeeId?: NewsCommitteeId;
  familyId?: FamilyId;
  memberId?: string;
  hasHibretOversight?: boolean;
  passwordHash: string; // empty string until claimed/assigned
  phone?: string;
  occupationAm?: string;
  personalPlan?: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface PublicAccountSummary {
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

export interface SanitizedAccount {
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

export interface UploadedFileMeta {
  id: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedById: string;
  uploadedAt: string;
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

export interface FamilyMeetingMinute {
  id: string;
  familyId: FamilyId;
  slot: number;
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

export interface PortalDatabase {
  schemaVersion: number;
  docsVaultPasswordHash: string;
  accounts: ServerAccountRecord[];
  newsPosts: Array<{
    id: string;
    titleAm: string;
    category: 'ዜና እና ኩነት' | 'ጥሪዎች እና ግንኙነት' | 'የተሰሩ ሥራዎች' | 'ማስታወቂያ';
    summaryAm: string;
    contentAm: string;
    authorName: string;
    publishedDate: string;
    imageUrl?: string;
    featured?: boolean;
    publishedToPublic: boolean;
    committeeId?: NewsCommitteeId;
  }>;
  callAnnouncements: CallAnnouncement[];
  documents: Array<{
    id: string;
    docCode: string;
    titleAm: string;
    category:
      | 'ዕቅዶች'
      | 'ኮንፈረንሶች'
      | 'ቃለ-ጉባኤዎች'
      | 'ሪፖርቶች'
      | 'መመሪያዎችና ልሳናት'
      | 'ግብረ-መልሶች';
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
  }>;
  sectorTasks: Array<{
    id: string;
    sectorId: CoordinatorSectorId;
    titleAm: string;
    descriptionAm: string;
    dueDate: string;
    assignedToAm: string;
    status: 'በመጠባበቅ ላይ' | 'በሂደት ላይ' | 'ተጠናቋል';
  }>;
  committeeNotes: NewsCommitteeNote[];
  committees: CommitteeRegistryItem[];
  familyActivities: Array<{
    id: string;
    familyId: FamilyId;
    titleAm: string;
    activityTypeAm: string;
    date: string;
    locationAm: string;
    attendeesCount: number;
    notesAm: string;
    recordedBy: string;
  }>;
  familyMeetingMinutes: FamilyMeetingMinute[];
  familyContributionSlots: FamilyContributionSlot[];
  members: Array<Record<string, unknown>>;
  experienceMedia: Array<{
    id: string;
    titleAm: string;
    mediaType: 'photo' | 'video';
    category: 'በጎ አድራጎት' | 'ኮንፈረንሶች' | 'የቤተሰብ ውይይት' | 'አረንጓዴ አሻራ';
    date: string;
    authorName: string;
    captionAm: string;
    url: string;
  }>;
  forms: {
    form1: Array<Record<string, unknown>>;
    form2: Array<Record<string, unknown>>;
    form3: Array<Record<string, unknown>>;
    form4: Array<Record<string, unknown>>;
    form5: Array<Record<string, unknown>>;
    form6: Array<Record<string, unknown>>;
    form7: Array<Record<string, unknown>>;
    form8: Array<Record<string, unknown>>;
  };
  formApprovals?: Record<
    string,
    {
      approved: boolean;
      approvedBy?: string;
      approvedDate?: string;
    }
  >;
  files: UploadedFileMeta[];
}
