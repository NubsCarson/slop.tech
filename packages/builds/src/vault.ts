import type { OrgId, ProjectId } from "@vc/kit";
import type { Platform, ReleaseTrack, StoreTarget } from "../gen/builds.ts";

export interface OrgSigningKey {
  readonly platform: Platform;
  readonly kind: "asc_p8" | "play_service_account" | "apple_developer_id" | "azure_artifact_signing";
  readonly secret: string;
  readonly kid?: string;
  readonly iss?: string;
  readonly azureTenantId?: string;
  readonly azureClientId?: string;
  readonly updatedAt: number;
}

export interface TargetMetadata {
  readonly org: OrgId;
  readonly project: ProjectId;
  readonly key: string;
  platform?: Platform;
  bundleId?: string;
  appStoreAppId?: string;
  betaGroupId?: string;
  packageName?: string;
  repo?: string;
  ref?: string;
  r2Bucket?: string;
  releaseTrack?: ReleaseTrack;
  activeJobId?: string;
  latestBuildId?: string;
  latestBuildVersion?: string;
  latestArtifactName?: string;
  latestArtifactSha256?: string;
  latestArtifactKey?: string;
  activeNotaryId?: string;
  activeVersionId?: string;
  activeSubmissionId?: string;
  publishedFeedUrl?: string;
  publishedDownloadUrl?: string;
  activeDeviceSessionId?: string;
  lastRecordingUrl?: string;
  lastRejectionReason?: string;
  lastState?: StoreTarget;
  readonly invitedTesterEmails: string[];
  readonly activeTesterEmails: string[];
}

export interface TargetMetadataView {
  readonly org: OrgId;
  readonly project: ProjectId;
  readonly key: string;
  readonly platform?: Platform;
  readonly bundleId?: string;
  readonly appStoreAppId?: string;
  readonly packageName?: string;
  readonly releaseTrack?: ReleaseTrack;
  readonly activeJobId?: string;
  readonly latestBuildId?: string;
  readonly latestBuildVersion?: string;
  readonly latestArtifactName?: string;
  readonly latestArtifactSha256?: string;
  readonly activeNotaryId?: string;
  readonly activeSubmissionId?: string;
  readonly publishedFeedUrl?: string;
  readonly publishedDownloadUrl?: string;
  readonly activeDeviceSessionId?: string;
  readonly lastRecordingUrl?: string;
  readonly lastRejectionReason?: string;
  readonly invitedTesterEmails: readonly string[];
  readonly activeTesterEmails: readonly string[];
}

function orgKeyId(org: OrgId, platform: Platform): string {
  return `${org}:${platform}`;
}

function targetId(org: OrgId, project: ProjectId, key: string): string {
  return `${org}:${project}:${key}`;
}

export class BuildVault {
  private readonly orgKeys = new Map<string, OrgSigningKey>();
  private readonly targets = new Map<string, TargetMetadata>();
  private readonly cellIndex = new Map<string, { readonly org: OrgId; readonly project: ProjectId; readonly key: string }>();

  /** @throws {never} */
  storeOrgKey(org: OrgId, key: OrgSigningKey): void {
    this.orgKeys.set(orgKeyId(org, key.platform), key);
  }

  /** @throws {never} */
  hasOrgKey(org: OrgId, platform: Platform): boolean {
    return this.orgKeys.has(orgKeyId(org, platform));
  }

  /** @throws {never} */
  leaseOrgKey(org: OrgId, platform: Platform): OrgSigningKey | undefined {
    return this.orgKeys.get(orgKeyId(org, platform));
  }

  /** @throws {never} */
  target(org: OrgId, project: ProjectId, key: string): TargetMetadata {
    const id = targetId(org, project, key);
    const existing = this.targets.get(id);
    if (existing !== undefined) return existing;
    const fresh: TargetMetadata = {
      org,
      project,
      key,
      invitedTesterEmails: [],
      activeTesterEmails: [],
    };
    this.targets.set(id, fresh);
    return fresh;
  }

  /** @throws {never} */
  findByKey(key: string): TargetMetadata | undefined {
    for (const meta of this.targets.values()) {
      if (meta.key === key) return meta;
    }
    return undefined;
  }

  /** @throws {never} */
  indexExternal(vendor: string, externalId: string, org: OrgId, project: ProjectId, key: string): void {
    this.cellIndex.set(`${vendor}:${externalId}`, { org, project, key });
  }

  /** @throws {never} */
  resolveExternal(vendor: string, externalId: string): { readonly org: OrgId; readonly project: ProjectId; readonly key: string } | undefined {
    return this.cellIndex.get(`${vendor}:${externalId}`);
  }

  /** @throws {never} */
  view(org: OrgId, project: ProjectId, key: string): TargetMetadataView {
    const meta = this.target(org, project, key);
    return {
      org: meta.org,
      project: meta.project,
      key: meta.key,
      platform: meta.platform,
      bundleId: meta.bundleId,
      appStoreAppId: meta.appStoreAppId,
      packageName: meta.packageName,
      releaseTrack: meta.releaseTrack,
      activeJobId: meta.activeJobId,
      latestBuildId: meta.latestBuildId,
      latestBuildVersion: meta.latestBuildVersion,
      latestArtifactName: meta.latestArtifactName,
      latestArtifactSha256: meta.latestArtifactSha256,
      activeNotaryId: meta.activeNotaryId,
      activeSubmissionId: meta.activeSubmissionId,
      publishedFeedUrl: meta.publishedFeedUrl,
      publishedDownloadUrl: meta.publishedDownloadUrl,
      activeDeviceSessionId: meta.activeDeviceSessionId,
      lastRecordingUrl: meta.lastRecordingUrl,
      lastRejectionReason: meta.lastRejectionReason,
      invitedTesterEmails: [...meta.invitedTesterEmails],
      activeTesterEmails: [...meta.activeTesterEmails],
    };
  }

  /** @throws {never} */
  reset(): void {
    this.orgKeys.clear();
    this.targets.clear();
    this.cellIndex.clear();
  }
}

export const buildsVault = new BuildVault();
