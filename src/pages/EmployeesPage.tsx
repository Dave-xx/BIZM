import React, { useMemo, useState } from 'react';
import { Plus, UserCog, Shield, Mail, History } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { inviteTeamMember, updateMemberAccess } from '../lib/firestoreService';
import { ROLE_PERMISSIONS, UserRole } from '../types/bizpilot';
import { EmptyState, Modal, StatusIndicator, useToast } from '../components/ui/Primitives';

const INVITABLE_ROLES: Array<Exclude<UserRole, 'owner'>> = [
  'manager',
  'cashier',
  'inventory_manager',
  'accountant',
];

export function EmployeesPage() {
  const { firebaseUser, activeBusiness, permissions, members, auditLogs } = useAuth();
  const { notify } = useToast();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<UserRole, 'owner'>>('cashier');
  const [submitting, setSubmitting] = useState(false);

  const sortedAuditLogs = useMemo(() => {
    return [...auditLogs].sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return tb - ta;
    });
  }, [auditLogs]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness || !firebaseUser) return;
    if (!fullName.trim() || !email.trim()) {
      notify('warning', 'Missing details', 'Provide both full name and Google account email.');
      return;
    }
    setSubmitting(true);
    try {
      await inviteTeamMember({
        business: activeBusiness,
        email,
        fullName,
        role,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Owner',
      });
      notify(
        'success',
        'Invitation sent',
        `${email.toLowerCase()} will see this workspace invite when signing in with Google.`
      );
      setInviteOpen(false);
      setFullName('');
      setEmail('');
      setRole('cashier');
    } catch (err: unknown) {
      notify('error', 'Failed to send invite', err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (memberUid: string, nextRole: UserRole, currentStatus: 'active' | 'suspended' | 'invited') => {
    if (!activeBusiness || !firebaseUser) return;
    try {
      await updateMemberAccess({
        business: activeBusiness,
        memberUid,
        role: nextRole,
        status: currentStatus === 'suspended' ? 'suspended' : 'active',
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Owner',
      });
      notify('success', 'Role updated', `Team member role set to ${ROLE_PERMISSIONS[nextRole].label}.`);
    } catch (err: unknown) {
      notify('error', 'Update failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleToggleSuspend = async (memberUid: string, currentRole: UserRole, currentStatus: 'active' | 'suspended' | 'invited') => {
    if (!activeBusiness || !firebaseUser) return;
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await updateMemberAccess({
        business: activeBusiness,
        memberUid,
        role: currentRole,
        status: nextStatus,
        actorUid: firebaseUser.uid,
        actorName: firebaseUser.displayName || 'Owner',
      });
      notify('info', nextStatus === 'suspended' ? 'Member suspended' : 'Member reactivated');
    } catch (err: unknown) {
      notify('error', 'Update failed', err instanceof Error ? err.message : 'Error');
    }
  };

  if (!permissions.canManageEmployees) {
    return (
      <EmptyState
        icon={<UserCog className="w-5 h-5" />}
        title="Team access management restricted"
        description="Only the Business Owner can invite staff, assign roles, or inspect team security logs."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#182230]">Employees &amp; Access Control</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            Role-based permissions and workspace audit logs for {activeBusiness?.name}
          </p>
        </div>
        <button
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Invite Team Member</span>
        </button>
      </div>

      {/* Active Team Table */}
      <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#182230]">Workspace Team ({members.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
              <tr>
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-3 font-medium">Email</th>
                <th className="py-3 px-3 font-medium">Assigned Role</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Access Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7EAF0]">
              {members.map((m) => {
                const isOwnerRow = m.role === 'owner' || m.uid === activeBusiness?.ownerId;
                return (
                  <tr key={m.uid} className="hover:bg-[#F6F8FC]/60">
                    <td className="py-3 px-4 font-medium text-[#182230]">
                      {m.fullName}
                      {m.uid === firebaseUser?.uid && (
                        <span className="ml-1.5 text-[11px] text-[#635BFF]">(You)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#667085]">{m.email}</td>
                    <td className="py-3 px-3">
                      {isOwnerRow ? (
                        <span className="font-medium text-[#182230]">Business Owner</span>
                      ) : (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.uid, e.target.value as UserRole, m.status)}
                          className="px-2.5 py-1.5 bg-white border border-[#E7EAF0] rounded-lg text-xs text-[#182230]"
                          aria-label={`Role for ${m.fullName}`}
                        >
                          {INVITABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_PERMISSIONS[r].label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <StatusIndicator
                        tone={m.status === 'active' ? 'success' : 'error'}
                        label={m.status === 'active' ? 'Active' : 'Suspended'}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!isOwnerRow && (
                        <button
                          onClick={() => handleToggleSuspend(m.uid, m.role, m.status)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#E7EAF0] rounded-lg hover:bg-[#F6F8FC] text-[#182230] cursor-pointer"
                        >
                          {m.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permissions Matrix */}
      <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#635BFF]" />
          <h2 className="text-sm font-semibold text-[#182230]">Role Permissions Overview</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-[#E7EAF0]">
          {(Object.keys(ROLE_PERMISSIONS) as UserRole[]).map((r) => {
            const info = ROLE_PERMISSIONS[r];
            return (
              <div key={r} className="bg-white p-4">
                <p className="text-xs font-semibold text-[#182230]">{info.label}</p>
                <p className="text-xs text-[#667085] mt-1 leading-relaxed">{info.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Log Trail */}
      <div className="bg-white border border-[#E7EAF0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7EAF0] flex items-center gap-2">
          <History className="w-4 h-4 text-[#667085]" />
          <h2 className="text-sm font-semibold text-[#182230]">Recent Workspace Audit Trail</h2>
        </div>
        {sortedAuditLogs.length === 0 ? (
          <p className="text-xs text-[#667085] p-6 text-center">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8FC] text-[#667085] border-b border-[#E7EAF0]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Actor</th>
                  <th className="py-2.5 px-3 font-medium">Resource</th>
                  <th className="py-2.5 px-4 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EAF0]">
                {sortedAuditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F6F8FC]/60">
                    <td className="py-2.5 px-4 font-mono text-[11px] font-medium text-[#182230]">{log.action}</td>
                    <td className="py-2.5 px-3 text-[#182230]">{log.actorName}</td>
                    <td className="py-2.5 px-3 capitalize text-[#667085]">{log.resourceType}</td>
                    <td className="py-2.5 px-4 text-[#667085]">{log.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        subtitle="Staff will accept the invitation upon signing in with their Google account email."
      >
        <form onSubmit={handleInvite} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#182230] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Brian Kamau"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Google Account Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@company.co.ke"
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg focus:outline-none focus:border-[#635BFF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#182230] mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Exclude<UserRole, 'owner'>)}
              className="w-full px-3 py-2 border border-[#E7EAF0] rounded-lg bg-white focus:outline-none focus:border-[#635BFF]"
            >
              {INVITABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_PERMISSIONS[r].label} — {ROLE_PERMISSIONS[r].description}
                </option>
              ))}
            </select>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 font-medium text-[#667085] border border-[#E7EAF0] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{submitting ? 'Sending...' : 'Send Invite'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
