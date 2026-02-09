import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProctoringPanel from './components/ProctoringPanel.jsx';

const QUESTIONS = [
  {
    id: 1,
    prompt: 'What is the primary reason for using proctoring in online assessments?'
  },
  {
    id: 2,
    prompt: 'Describe a situation where a focus change should be flagged.'
  },
  {
    id: 3,
    prompt: 'How would you respond if screen sharing is stopped mid-assessment?'
  }
];

const HEARTBEAT_INTERVAL_MS = 15000;

const formatTimestamp = (date) => date.toLocaleTimeString();

export default function App() {
  const [hasConsent, setHasConsent] = useState(false);
  const [isAssessmentActive, setIsAssessmentActive] = useState(false);
  const [events, setEvents] = useState([]);
  const [mediaState, setMediaState] = useState({
    camera: 'idle',
    microphone: 'idle',
    screen: 'idle'
  });
  const [warnings, setWarnings] = useState([]);
  const [remainingSeconds, setRemainingSeconds] = useState(15 * 60);
  const heartbeatRef = useRef(null);
  const timerRef = useRef(null);
  const endpointRef = useRef(import.meta.env.VITE_PROCTORING_ENDPOINT || '');
  const cameraStreamRef = useRef(null);
  const screenStreamRef = useRef(null);

  const logEvent = useCallback((type, payload = {}) => {
    const event = {
      id: crypto.randomUUID(),
      timestamp: new Date(),
      type,
      payload
    };
    setEvents((prev) => [event, ...prev]);
    if (endpointRef.current) {
      fetch(endpointRef.current, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'demo-session-001',
          type,
          payload,
          occurredAt: event.timestamp.toISOString()
        })
      }).catch(() => undefined);
    }
  }, []);

  const addWarning = useCallback((message) => {
    setWarnings((prev) => {
      if (prev.includes(message)) {
        return prev;
      }
      return [...prev, message];
    });
  }, []);

  const startHeartbeat = useCallback(() => {
    if (heartbeatRef.current) {
      return;
    }
    heartbeatRef.current = setInterval(() => {
      logEvent('heartbeat', {
        camera: mediaState.camera,
        microphone: mediaState.microphone,
        screen: mediaState.screen,
        visibility: document.visibilityState
      });
    }, HEARTBEAT_INTERVAL_MS);
  }, [logEvent, mediaState]);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current) {
      return;
    }
    timerRef.current = setInterval(() => {
      setRemainingSeconds((prev) => Math.max(prev - 1, 0));
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const requestCameraAndMic = useCallback(async () => {
    try {
      if (cameraStreamRef.current) {
        setMediaState((prev) => ({ ...prev, camera: 'active', microphone: 'active' }));
        return;
      }
      setMediaState((prev) => ({ ...prev, camera: 'pending', microphone: 'pending' }));
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      stream.getTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          setMediaState((prev) => ({ ...prev, camera: 'stopped', microphone: 'stopped' }));
          addWarning('Camera or microphone stopped during the assessment.');
          logEvent('device.stopped', { target: 'camera+microphone' });
        });
      });
      cameraStreamRef.current = stream;
      setMediaState((prev) => ({ ...prev, camera: 'active', microphone: 'active' }));
      logEvent('permissions.granted', { target: 'camera+microphone' });
    } catch (error) {
      setMediaState((prev) => ({ ...prev, camera: 'blocked', microphone: 'blocked' }));
      addWarning('Camera and microphone permissions are required to begin the assessment.');
      logEvent('permissions.denied', {
        target: 'camera+microphone',
        message: error?.message
      });
    }
  }, [addWarning, logEvent]);

  const requestScreenShare = useCallback(async () => {
    try {
      if (screenStreamRef.current) {
        setMediaState((prev) => ({ ...prev, screen: 'active' }));
        return;
      }
      setMediaState((prev) => ({ ...prev, screen: 'pending' }));
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false
      });
      const [track] = stream.getVideoTracks();
      track.addEventListener('ended', () => {
        setMediaState((prev) => ({ ...prev, screen: 'stopped' }));
        addWarning('Screen sharing stopped. Resume to continue the assessment.');
        logEvent('screen.stopped');
      });
      screenStreamRef.current = stream;
      setMediaState((prev) => ({ ...prev, screen: 'active' }));
      logEvent('permissions.granted', { target: 'screen' });
    } catch (error) {
      setMediaState((prev) => ({ ...prev, screen: 'blocked' }));
      addWarning('Screen sharing is required to begin the assessment.');
      logEvent('permissions.denied', { target: 'screen', message: error?.message });
    }
  }, [addWarning, logEvent]);

  const startAssessment = useCallback(async () => {
    if (!hasConsent) {
      addWarning('Consent is required before starting the assessment.');
      logEvent('assessment.blocked', { reason: 'consent_required' });
      return;
    }
    if (mediaState.camera !== 'active' || mediaState.microphone !== 'active') {
      await requestCameraAndMic();
    }
    if (mediaState.screen !== 'active') {
      await requestScreenShare();
    }
    const cameraReady = Boolean(cameraStreamRef.current);
    const screenReady = Boolean(screenStreamRef.current);
    if (!cameraReady || !screenReady) {
      addWarning('All proctoring checks must pass before starting.');
      logEvent('assessment.blocked', { reason: 'checks_incomplete' });
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      logEvent('fullscreen.entered');
    } catch (error) {
      addWarning('Unable to enter full screen mode. Please allow full screen.');
      logEvent('fullscreen.failed', { message: error?.message });
    }
    setIsAssessmentActive(true);
    logEvent('assessment.started');
    startHeartbeat();
    startTimer();
  }, [
    addWarning,
    hasConsent,
    logEvent,
    mediaState,
    requestCameraAndMic,
    requestScreenShare,
    startHeartbeat,
    startTimer
  ]);

  const stopAssessment = useCallback(() => {
    setIsAssessmentActive(false);
    logEvent('assessment.ended');
    stopHeartbeat();
    stopTimer();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    setMediaState({ camera: 'idle', microphone: 'idle', screen: 'idle' });
  }, [logEvent, stopHeartbeat, stopTimer]);

  const consentAndStart = useCallback(async () => {
    setHasConsent(true);
    logEvent('consent.accepted');
    await requestCameraAndMic();
    await requestScreenShare();
  }, [logEvent, requestCameraAndMic, requestScreenShare]);

  useEffect(() => {
    const handleVisibility = () => {
      logEvent('visibility.changed', { state: document.visibilityState });
      if (document.visibilityState !== 'visible') {
        addWarning('Tab visibility changed. This will be flagged for review.');
      }
    };

    const handleBlur = () => {
      logEvent('window.blur');
      addWarning('Window lost focus. This will be flagged for review.');
    };

    const handleFocus = () => {
      logEvent('window.focus');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [addWarning, logEvent]);

  useEffect(() => {
    if (!isAssessmentActive) {
      return undefined;
    }

    const blockEvent = (event, type) => {
      event.preventDefault();
      logEvent(`security.blocked.${type}`);
      addWarning(`Blocked ${type} during the assessment.`);
    };

    const handleContextMenu = (event) => blockEvent(event, 'contextmenu');
    const handleCopy = (event) => blockEvent(event, 'copy');
    const handlePaste = (event) => blockEvent(event, 'paste');
    const handleCut = (event) => blockEvent(event, 'cut');
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && document.fullscreenElement) {
        blockEvent(event, 'escape');
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('cut', handleCut);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [addWarning, isAssessmentActive, logEvent]);

  useEffect(() => {
    if (remainingSeconds === 0 && isAssessmentActive) {
      stopAssessment();
    }
  }, [isAssessmentActive, remainingSeconds, stopAssessment]);

  const timeDisplay = useMemo(() => {
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = String(remainingSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }, [remainingSeconds]);

  const readyToStart = hasConsent &&
    mediaState.camera === 'active' &&
    mediaState.microphone === 'active' &&
    mediaState.screen === 'active';

  return (
    <main>
      <header>
        <div>
          <h1>Online Assessment Proctoring</h1>
          <p>Sample React app showing core proctoring signals during an assessment.</p>
        </div>
        <div>
          <div className="timer">Time remaining: {timeDisplay}</div>
          <div className="footer-note">Session ID: demo-session-001</div>
        </div>
      </header>

      <div className="grid">
        <section className="card">
          <h2>Assessment Flow</h2>
          {QUESTIONS.map((question) => (
            <div key={question.id} className="question">
              <strong>Question {question.id}</strong>
              <p>{question.prompt}</p>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button
              className="primary"
              type="button"
              disabled={!readyToStart || isAssessmentActive}
              onClick={startAssessment}
            >
              Start assessment
            </button>
            <button
              className="ghost"
              type="button"
              disabled={!isAssessmentActive}
              onClick={stopAssessment}
            >
              End assessment
            </button>
          </div>
          {!readyToStart && (
            <p className="footer-note">
              Complete consent and device checks before starting the assessment.
            </p>
          )}
        </section>

        <ProctoringPanel
          hasConsent={hasConsent}
          mediaState={mediaState}
          warnings={warnings}
          onAcceptConsent={consentAndStart}
          onRequestCamera={requestCameraAndMic}
          onRequestScreen={requestScreenShare}
        />

        <section className="card">
          <h2>Event Log</h2>
          <div className="log">
            <ul className="list">
              {events.length === 0 && <li>No proctoring events yet.</li>}
              {events.map((event) => (
                <li key={event.id}>
                  <strong>{event.type}</strong> — {formatTimestamp(event.timestamp)}
                  {event.payload && Object.keys(event.payload).length > 0 && (
                    <div className="footer-note">
                      {JSON.stringify(event.payload)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {!hasConsent && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>Consent & Privacy Notice</h3>
            <p>
              This assessment uses proctoring. We will request access to your
              camera, microphone, and screen sharing to verify assessment
              integrity. We also collect focus/visibility change events.
            </p>
            <p>
              By continuing, you agree to be monitored during the assessment.
              Your events are recorded for review.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button className="primary" type="button" onClick={consentAndStart}>
                I agree and start checks
              </button>
              <button className="ghost" type="button">
                View privacy policy
              </button>
            </div>
            <div className="footer-note">
              You must accept to continue.
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
