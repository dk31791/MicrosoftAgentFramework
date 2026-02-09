const statusLabel = (value) => {
  switch (value) {
    case 'active':
      return { label: 'Active', className: 'badge active' };
    case 'pending':
      return { label: 'Checking', className: 'badge warning' };
    case 'blocked':
      return { label: 'Blocked', className: 'badge warning' };
    case 'stopped':
      return { label: 'Stopped', className: 'badge warning' };
    default:
      return { label: 'Idle', className: 'badge' };
  }
};

export default function ProctoringPanel({
  hasConsent,
  mediaState,
  warnings,
  onAcceptConsent,
  onRequestCamera,
  onRequestScreen
}) {
  const cameraStatus = statusLabel(mediaState.camera);
  const micStatus = statusLabel(mediaState.microphone);
  const screenStatus = statusLabel(mediaState.screen);

  return (
    <section className="card">
      <h2>Proctoring Checks</h2>
      <p className="footer-note">
        These checks verify the candidate environment before and during the assessment.
      </p>

      <ul className="list">
        <li>
          Camera
          <span className={cameraStatus.className}>{cameraStatus.label}</span>
        </li>
        <li>
          Microphone
          <span className={micStatus.className}>{micStatus.label}</span>
        </li>
        <li>
          Screen sharing
          <span className={screenStatus.className}>{screenStatus.label}</span>
        </li>
      </ul>

      <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
        <button className="ghost" type="button" onClick={onRequestCamera}>
          Recheck camera/mic
        </button>
        <button className="ghost" type="button" onClick={onRequestScreen}>
          Recheck screen share
        </button>
      </div>

      {!hasConsent && (
        <p className="footer-note">
          Consent not yet recorded. Use the consent dialog to begin.
        </p>
      )}

      {warnings.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <strong>Warnings</strong>
          <ul className="list">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {!hasConsent && (
        <button className="primary" type="button" onClick={onAcceptConsent}>
          Accept consent & run checks
        </button>
      )}
    </section>
  );
}
