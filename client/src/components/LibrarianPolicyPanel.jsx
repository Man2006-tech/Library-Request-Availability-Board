import { useState } from 'react';

const DEFAULT_POLICY = {
  loanDays: 14,
  renewalDays: 7,
  maxRenewals: 2,
  finePerDay: 50,
};

const cardStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  padding: '20px',
  marginBottom: '16px',
  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
};

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '14px',
  boxSizing: 'border-box',
};

const primaryBtnStyle = {
  background: '#13294b',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  padding: '9px 16px',
  fontWeight: 600,
  cursor: 'pointer',
};

const goldBtnStyle = {
  background: '#d4a017',
  color: '#13294b',
  border: 'none',
  borderRadius: '8px',
  padding: '9px 16px',
  fontWeight: 700,
  cursor: 'pointer',
};

export default function LibrarianPolicyPanel({
  initialPolicy = DEFAULT_POLICY,
  activeLoans = [],
  onSavePolicy,
  onOverrideRenew,
  onExportCsv,
}) {
  const [policy, setPolicy] = useState({ ...DEFAULT_POLICY, ...initialPolicy });
  const [policyMsg, setPolicyMsg] = useState('');

  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideMsg, setOverrideMsg] = useState('');

  const [exportMsg, setExportMsg] = useState('');

  const handlePolicyChange = (field, value) => {
    setPolicy((prev) => ({ ...prev, [field]: Number(value) }));
    setPolicyMsg('');
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (policy.loanDays < 1 || policy.renewalDays < 1 || policy.maxRenewals < 0 || policy.finePerDay < 0) {
      setPolicyMsg('Please enter valid non-negative values (loan and renewal days must be at least 1).');
      return;
    }
    try {
      if (onSavePolicy) await onSavePolicy(policy);
      setPolicyMsg('Loan policy saved.');
    } catch (err) {
      setPolicyMsg(err.message || 'Failed to save loan policy.');
    }
  };

  const handleOverrideSubmit = async (e) => {
    e.preventDefault();
    if (!selectedLoanId) {
      setOverrideMsg('Select an active loan first.');
      return;
    }
    if (overrideReason.trim().length < 5) {
      setOverrideMsg('Provide a reason of at least 5 characters.');
      return;
    }
    try {
      if (onOverrideRenew) {
        await onOverrideRenew({ loanId: selectedLoanId, reason: overrideReason.trim() });
      }
      setSelectedLoanId('');
      setOverrideReason('');
      setOverrideMsg('Override renewal recorded.');
    } catch (err) {
      setOverrideMsg(err.message || 'Failed to apply override renewal.');
    }
  };

  const handleExport = async () => {
    try {
      if (onExportCsv) await onExportCsv('overdue');
      setExportMsg('Overdue report export requested.');
    } catch (err) {
      setExportMsg(err.message || 'Export failed.');
    }
  };

  return (
    <section aria-label="Librarian Policy and Controls" style={{ maxWidth: '900px', margin: '0 auto' }}>
      <div style={{ ...cardStyle, background: '#13294b', color: '#ffffff' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px' }}>Librarian Policy &amp; Controls</h2>
            <p style={{ margin: '4px 0 0', opacity: 0.85, fontSize: '14px' }}>
              Configure borrowing rules, apply audited renewal overrides, and export overdue reports.
            </p>
          </div>
          <button type="button" onClick={handleExport} style={goldBtnStyle}>
            Export Overdue CSV
          </button>
        </div>
        {exportMsg && <p role="status" aria-live="polite" style={{ margin: '10px 0 0', fontSize: '13px', color: '#fde68a' }}>{exportMsg}</p>}
      </div>

      <form onSubmit={handleSavePolicy} style={cardStyle}>
        <h3 style={{ marginTop: 0, color: '#13294b' }}>Loan, Renewal &amp; Fine Policy</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Default Loan Days
            <input
              type="number"
              min="1"
              value={policy.loanDays}
              onChange={(e) => handlePolicyChange('loanDays', e.target.value)}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Renewal Extension Days
            <input
              type="number"
              min="1"
              value={policy.renewalDays}
              onChange={(e) => handlePolicyChange('renewalDays', e.target.value)}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Max Renewals
            <input
              type="number"
              min="0"
              value={policy.maxRenewals}
              onChange={(e) => handlePolicyChange('maxRenewals', e.target.value)}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Overdue Fine / Day (PKR)
            <input
              type="number"
              min="0"
              value={policy.finePerDay}
              onChange={(e) => handlePolicyChange('finePerDay', e.target.value)}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>
        </div>
        <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button type="submit" style={primaryBtnStyle}>Save Policy</button>
          {policyMsg && <span role="status" aria-live="polite" style={{ fontSize: '13px', color: '#334155' }}>{policyMsg}</span>}
        </div>
      </form>

      <form onSubmit={handleOverrideSubmit} style={cardStyle}>
        <h3 style={{ marginTop: 0, color: '#13294b' }}>Override Renewal (Mandatory Reason)</h3>
        <div style={{ display: 'grid', gap: '12px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Active Loan
            <select
              value={selectedLoanId}
              onChange={(e) => setSelectedLoanId(e.target.value)}
              style={{ ...inputStyle, marginTop: '4px' }}
            >
              <option value="">Choose an active loan...</option>
              {activeLoans.map((loan) => (
                <option key={loan.id} value={loan.id}>
                  {loan.bookTitle} — {loan.studentName} (Due: {loan.dueDate})
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Reason for Override
            <textarea
              rows="2"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              maxLength={250}
              placeholder="e.g., Approved exam-week extension"
              style={{ ...inputStyle, marginTop: '4px', resize: 'vertical' }}
            />
          </label>
        </div>
        <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button type="submit" style={primaryBtnStyle}>Apply Override Renew</button>
          {overrideMsg && <span role="status" aria-live="polite" style={{ fontSize: '13px', color: '#334155' }}>{overrideMsg}</span>}
        </div>
      </form>
    </section>
  );
}