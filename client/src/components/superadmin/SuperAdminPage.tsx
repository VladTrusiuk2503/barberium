import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  deleteLeadInvite,
  importLeadInvites,
  impersonateUser,
  listLeadInvites,
  listUsers,
  saveSuperAdminSessionBackup,
  type LeadInviteListItem,
  type SuperAdminUserListItem,
} from '../../api/superAdminApi';
import { useAuth } from '../adminLoginPage/AuthContext';
import styles from './SuperAdminPage.module.css';

type InviteFilter = 'Pending' | 'Expired' | 'Claimed' | 'all';

const SAMPLE_CSV =
  'BarbershopName,FullAddress,TimeZone\n' +
  'Example Barbershop,"123 Main St, City, ST 12345",America/New_York\n';

const downloadSampleCsv = () => {
  const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lead-invites-sample.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

const SuperAdminPage: React.FC = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<SuperAdminUserListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actingId, setActingId] = useState<string | null>(null);

  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState('');
  const [inviteFilter, setInviteFilter] = useState<InviteFilter>('Pending');
  const [inviteSearch, setInviteSearch] = useState('');
  const [inviteSearchApplied, setInviteSearchApplied] = useState('');
  const [invites, setInvites] = useState<LeadInviteListItem[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadUsers = useCallback(async (term?: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await listUsers(term);
      setUsers(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadInvites = useCallback(async (
    filter: InviteFilter = inviteFilter,
    searchTerm: string = inviteSearchApplied,
  ) => {
    setInvitesLoading(true);
    try {
      const data = await listLeadInvites(filter, searchTerm);
      setInvites(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load invites');
    } finally {
      setInvitesLoading(false);
    }
  }, [inviteFilter, inviteSearchApplied]);

  useEffect(() => {
    if (user?.Role !== 'SuperAdmin') {
      navigate('/settings', { replace: true });
      return;
    }
    loadUsers();
  }, [user?.Role, navigate, loadUsers]);

  useEffect(() => {
    if (user?.Role === 'SuperAdmin') {
      loadInvites(inviteFilter, inviteSearchApplied);
    }
  }, [user?.Role, inviteFilter, inviteSearchApplied, loadInvites]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadUsers(search);
  };

  const handleInviteSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteSearchApplied(inviteSearch.trim());
  };

  const handleImpersonate = async (target: SuperAdminUserListItem) => {
    if (target.locationCount === 0) {
      setError('This user has no locations yet.');
      return;
    }
    setActingId(target.id);
    setError('');
    try {
      saveSuperAdminSessionBackup();
      const auth = await impersonateUser(target.id);
      localStorage.setItem('isImpersonating', 'true');
      login(auth);
      window.location.href = '/schedule';
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Impersonation failed');
    } finally {
      setActingId(null);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setError('');
    setImportNote('');
    try {
      const result = await importLeadInvites(file);
      const parts = [`Added ${result.created}`];
      if (result.skipped > 0) parts.push(`skipped ${result.skipped}`);
      setImportNote(parts.join(' · '));
      if (result.errors.length > 0) {
        setError(result.errors.slice(0, 5).join(' '));
      }
      setInviteFilter('Pending');
      setInviteSearch('');
      setInviteSearchApplied('');
      await loadInvites('Pending', '');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteInvite = async (inv: LeadInviteListItem) => {
    if (!window.confirm(`Delete claim link for “${inv.shopName}”?`)) return;
    setDeletingId(inv.id);
    setError('');
    try {
      await deleteLeadInvite(inv.id);
      setInvites((prev) => prev.filter((i) => i.id !== inv.id));
      setImportNote(`Deleted invite for ${inv.shopName}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  if (user?.Role !== 'SuperAdmin') return null;

  const filters: { id: InviteFilter; label: string }[] = [
    { id: 'Pending', label: 'Active' },
    { id: 'Expired', label: 'Expired' },
    { id: 'Claimed', label: 'Claimed' },
    { id: 'all', label: 'All' },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Super Admin</h1>
      </header>

      {error && <div className={styles.error}>{error}</div>}

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Lead claim links</h2>
        </div>

        <div className={styles.leadActions}>
          <label className={styles.uploadBtn}>
            {importing ? 'Importing…' : 'Upload CSV'}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              disabled={importing}
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={downloadSampleCsv}
          >
            Get sample
          </button>
        </div>

        <div className={styles.filterRow}>
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={inviteFilter === f.id ? styles.filterActive : styles.filterBtn}
              onClick={() => setInviteFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <form className={styles.searchForm} onSubmit={handleInviteSearch}>
          <input
            type="search"
            placeholder="Search by shop, address, or token…"
            value={inviteSearch}
            onChange={(e) => setInviteSearch(e.target.value)}
            className={styles.searchInput}
          />
          <button type="submit" disabled={invitesLoading}>
            Search
          </button>
          {inviteSearchApplied && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={() => {
                setInviteSearch('');
                setInviteSearchApplied('');
              }}
            >
              Clear
            </button>
          )}
        </form>

        {importNote && <p className={styles.importSummary}>{importNote}</p>}

        {invitesLoading ? (
          <p className={styles.muted}>Loading invites…</p>
        ) : invites.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Shop</th>
                  <th>Status</th>
                  <th>Claim URL</th>
                  <th className={styles.actionsCol}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <strong className={styles.shopName}>{inv.shopName}</strong>
                      <span className={styles.meta}>
                        {inv.address} · {inv.timeZone}
                        <br />
                        expires {inv.expiresAt.slice(0, 10)}
                      </span>
                    </td>
                    <td>
                      <span className={styles.status}>
                        {inv.status}
                      </span>
                    </td>
                    <td className={styles.claimUrlCell}>
                      <code className={styles.claimUrl}>{inv.claimUrl}</code>
                    </td>
                    <td className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        disabled={deletingId === inv.id}
                        onClick={() => handleDeleteInvite(inv)}
                      >
                        {deletingId === inv.id ? '…' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.muted}>
            {inviteSearchApplied
              ? `No invites match “${inviteSearchApplied}”.`
              : 'No invites in this filter.'}
          </p>
        )}
      </section>

      <header className={styles.header}>
        <h2>Accounts</h2>
      </header>

      <form className={styles.searchForm} onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search by email or username…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={styles.searchInput}
        />
        <button type="submit" disabled={loading}>
          Search
        </button>
      </form>

      {loading ? (
        <p className={styles.muted}>Loading…</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Account</th>
                <th>Status</th>
                <th>Locations</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong className={styles.shopName}>{u.username}</strong>
                    <span className={styles.meta}>{u.email}</span>
                  </td>
                  <td>{u.subscriptionStatus}</td>
                  <td>{u.locationCount}</td>
                  <td>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      disabled={actingId === u.id || u.locationCount === 0}
                      onClick={() => handleImpersonate(u)}
                    >
                      {actingId === u.id ? 'Opening…' : 'Open account'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && users.length === 0 && (
        <p className={styles.muted}>No users found.</p>
      )}
    </div>
  );
};

export default SuperAdminPage;
