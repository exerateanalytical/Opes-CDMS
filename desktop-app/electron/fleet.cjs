/**
 * Web Fleet Governance Heartbeat, Remote Access Control, Policy Enforcement
 * & Bidirectional Hospital Branding Sync for OPES CDMS Desktop (v1.1.0).
 */
'use strict';

const os = require('node:os');

class FleetGovernanceService {
  constructor({localDb, deviceFingerprint, appVersion = '1.1.0', onFleetUpdate, onRemoteCommand}) {
    this.localDb = localDb;
    this.workstationId = `WS-${String(deviceFingerprint || 'LOCAL').slice(0, 16).toUpperCase()}`;
    this.appVersion = appVersion;
    this.onFleetUpdate = typeof onFleetUpdate === 'function' ? onFleetUpdate : null;
    this.onRemoteCommand = typeof onRemoteCommand === 'function' ? onRemoteCommand : null;
    this.timer = null;
    this.inFlight = false;
  }

  getWorkstationId() {
    return this.workstationId;
  }

  getState() {
    return {
      workstationId: this.workstationId,
      hostname: os.hostname(),
      osPlatform: process.platform,
      osRelease: os.release(),
      appVersion: this.appVersion,
      ...this.localDb.getFleetState(),
    };
  }

  start(getContext) {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      const ctx = typeof getContext === 'function' ? getContext() : null;
      if (ctx && ctx.bearerToken && ctx.syncEndpoint) {
        this.sendHeartbeat(ctx).catch(() => {});
      }
    }, 5 * 60_000);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async sendHeartbeat({syncEndpoint, bearerToken, activeStaff, signedInEmail, lanStatus}) {
    if (!syncEndpoint || !bearerToken || this.inFlight) {
      return this.getState();
    }
    this.inFlight = true;
    try {
      const curState = this.localDb.getFleetState();
      const branding = this.localDb.getHospitalBranding();
      const base = String(syncEndpoint).replace(/\/+$/, '');
      const res = await fetch(`${base}/api/v1/desktop/fleet/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          workstationId: this.workstationId,
          hostname: os.hostname(),
          osPlatform: process.platform,
          osRelease: os.release(),
          appVersion: this.appVersion,
          lastUserEmail: signedInEmail || (activeStaff && activeStaff.username) || '',
          lastUserName: (activeStaff && activeStaff.fullName) || '',
          lastUserRole: (activeStaff && activeStaff.role) || '',
          lanHubActive: Boolean(lanStatus && lanStatus.running),
          connectedPeersCount: Array.isArray(lanStatus && lanStatus.peers) ? lanStatus.peers.length : 0,
          ackCommandNonce: curState.lastCommandAckNonce || '',
          brandingVersionApplied: branding.updatedAt || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Fleet heartbeat HTTP ${res.status}`);
      }

      const nextPatch = {
        approvalStatus: data.approvalStatus || 'APPROVED',
        statusReason: data.statusReason || '',
        policy: data.policy || curState.policy,
        lastHeartbeatAt: data.serverTime || new Date().toISOString(),
        managedByCloud: true,
      };

      // Sync cloud branding down when provided and newer or forced
      let brandingApplied = false;
      if (data.branding && typeof data.branding === 'object') {
        const remoteTs = Date.parse(data.branding.updatedAt || '') || 0;
        const localTs = Date.parse(branding.updatedAt || '') || 0;
        if (
          data.pendingCommand === 'PUSH_BRANDING' ||
          remoteTs > localTs ||
          (!branding.logoDataUrl && data.branding.logoDataUrl)
        ) {
          this.localDb.saveHospitalBranding(data.branding, 'cloud-fleet-sync');
          nextPatch.brandingVersionApplied = data.branding.updatedAt || new Date().toISOString();
          brandingApplied = true;
        }
      }

      let executedCommand = '';
      if (
        data.pendingCommand &&
        data.commandNonce &&
        data.commandNonce !== curState.lastCommandAckNonce
      ) {
        executedCommand = String(data.pendingCommand);
        nextPatch.lastCommandAckNonce = String(data.commandNonce);
        if (executedCommand === 'WIPE_LOCAL_DATA') {
          this.localDb.wipeAllLocalClinicalData('cloud-fleet-admin');
        }
        if (this.onRemoteCommand) {
          this.onRemoteCommand(executedCommand, data);
        }
      }

      this.localDb.saveFleetState(nextPatch);
      const updated = this.getState();
      if (this.onFleetUpdate) {
        this.onFleetUpdate({...updated, brandingApplied, executedCommand});
      }
      return {...updated, brandingApplied, executedCommand};
    } finally {
      this.inFlight = false;
    }
  }

  async syncBranding({syncEndpoint, bearerToken, pushLocal = false}) {
    if (!syncEndpoint || !bearerToken) {
      throw new Error('Sign in to your opescdms.com hospital account first to sync Hospital Branding.');
    }
    const base = String(syncEndpoint).replace(/\/+$/, '');
    if (pushLocal) {
      const localBranding = this.localDb.getHospitalBranding();
      const res = await fetch(`${base}/api/v1/desktop/branding`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify(localBranding),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Branding push failed (HTTP ${res.status}).`);
      if (data.branding) {
        return this.localDb.saveHospitalBranding(data.branding, 'cloud-branding-sync');
      }
      return localBranding;
    }
    const res = await fetch(`${base}/api/v1/desktop/branding`, {
      method: 'GET',
      headers: {Authorization: `Bearer ${bearerToken}`},
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Branding fetch failed (HTTP ${res.status}).`);
    if (data.branding) {
      return this.localDb.saveHospitalBranding(data.branding, 'cloud-branding-sync');
    }
    return this.localDb.getHospitalBranding();
  }
}

module.exports = {FleetGovernanceService};
