import { useEffect, useState } from 'preact/hooks';
import { Bundle, keyFingerprint, verifyBundle, VerifyReport } from '@shared/bundle';
import { describeChange, diffValues } from '@shared/diff';
import { shortFingerprint } from '@shared/hash';
import { api } from '../../api';
import { navigate } from '../../router';
import { guideMark } from '../../state/guide';
import { serverConfig } from '../../state/setup';
import { tamperOneCharacter } from '../../trust/tamper';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';

interface Result {
  report: VerifyReport;
  urlHashOk: boolean | null;
  changes: string[];
  label: string;
  trustedKey: string | null;
}

async function check(bundle: Bundle, label: string, original?: Bundle | null): Promise<Result> {
  let trustedKey: string | null;
  try {
    trustedKey = (await api.centreKey()).publicKeyHex;
  } catch {
    trustedKey = null;
  }
  const report = await verifyBundle(bundle, trustedKey);
  const fragment = location.hash.slice(1);
  const urlHashOk = fragment && /^[0-9a-f]{64}$/.test(fragment) ? fragment === bundle.finalHash : null;
  if (urlHashOk === false) report.problems.push('The fingerprint in the link does not match this sheet.');
  let changes: string[] = [];
  if (!report.ok && original) {
    const seq = report.chain.firstBrokenSeq;
    changes = diffValues(seq !== undefined ? original.events[seq] : original.answers, seq !== undefined ? bundle.events[seq] : bundle.answers).map(describeChange);
  } else if (!report.ok) {
    try {
      changes = (await api.verify(bundle)).changes ?? [];
    } catch {
      /* server copy not available */
    }
  }
  const ok = report.ok && urlHashOk !== false;
  guideMark(ok ? 'verified' : 'tampered');
  return { report: { ...report, ok }, urlHashOk, changes, label, trustedKey };
}

export function Verify({ id }: { id?: string }) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tamperNote, setTamperNote] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setBusy(true);
    api
      .submission(id)
      .then(async (b: Bundle) => {
        setBundle(b);
        setResult(await check(b, 'Stored submission'));
      })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, [id]);

  async function onFile(file: File) {
    setError(null);
    setTamperNote(null);
    setBusy(true);
    try {
      const b = JSON.parse(await file.text()) as Bundle;
      if (b?.format !== 'bolpen-bundle-1') throw new Error('This file is not a Bolpen bundle.');
      setBundle(b);
      setResult(await check(b, file.name));
    } catch (e: any) {
      setError(e?.message ?? 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  }

  async function tamperTest() {
    if (!bundle) return;
    const t = tamperOneCharacter(bundle);
    setTamperNote(`Tamper test: ${t.description}`);
    setResult(await check(t.bundle, 'Tampered copy (demo)', bundle));
  }

  return (
    <main class="screen narrow">
      <AppHeader />
      <span class="eyebrow">For examiners</span>
      <h1 style={{ marginTop: '8px' }}>Verify an answer sheet</h1>
      <p class="muted">Bolpen recomputes every fingerprint in the answer record and checks the centre's signature. Any change, even one character, shows up.</p>

      {!id && (
        <label class="dropzone" style={{ marginBottom: '18px' }}>
          <Icon name="upload" size={28} />
          <strong>Choose the signed record (.bolpen.json)</strong>
          <span class="small">The file the student or centre downloaded from the answer sheet. It is checked in your browser.</span>
          <input
            type="file"
            accept=".json,application/json"
            data-testid="bundle-file"
            onChange={(e) => e.currentTarget.files?.[0] && onFile(e.currentTarget.files[0])}
            style={{ margin: '0 auto' }}
          />
        </label>
      )}

      {busy && <p>Checking…</p>}
      {error && <p class="notice error">{error}</p>}
      {result && <Verdict result={result} bundle={bundle} />}
      {tamperNote && <p class="notice warn small">{tamperNote}</p>}

      {bundle && (
        <div class="row" style={{ marginTop: '18px' }}>
          {bundle.submission && (
            <button class="btn" onClick={() => navigate(`/sheet/${bundle.submission!.id}`)}>
              Open the answer sheet
            </button>
          )}
          {serverConfig.value.demoMode && (
            <button class="btn" onClick={tamperTest} data-testid="tamper-test">
              Try the tamper test (change one character)
            </button>
          )}
          {result && result.label !== 'Stored submission' && bundle && (
            <button class="btn quiet" onClick={async () => (setTamperNote(null), setResult(await check(bundle, 'Original')))}>
              Check the original again
            </button>
          )}
        </div>
      )}
    </main>
  );
}

function Verdict({ result, bundle }: { result: Result; bundle: Bundle | null }) {
  const r = result.report;
  const [fp, setFp] = useState<string>('');
  useEffect(() => {
    if (bundle?.submission) keyFingerprint(bundle.submission.centreKey).then(setFp);
  }, [bundle?.submission?.centreKey]);
  if (r.ok) {
    return (
      <section class="verdict ok" role="status" data-testid="verdict" data-ok="true">
        <h2>Untouched</h2>
        <p>
          {r.eventCount} events,{' '}
          {r.voiceUtterances
            ? `recorded by voice (${r.voiceUtterances} spoken${r.typedUtterances ? `, ${r.typedUtterances} typed test lines` : ''})`
            : `recorded with typed test input (${r.typedUtterances} lines, no voice)`}
          , signed by centre key <span class="mono">{shortFingerprint(fp)}</span>
          {bundle?.submission ? ` (${bundle.submission.centreName})` : ''}.
        </p>
        <p class="small">
          Fingerprint <span class="mono">{shortFingerprint(bundle?.finalHash ?? '')}</span>
          {result.urlHashOk ? ' matches the link.' : '.'} Checked: hash chain, question paper, answers, final fingerprint, Ed25519 signature
          {r.keyMatches ? ', centre key' : ''}.
        </p>
      </section>
    );
  }
  const first = r.chain.firstBrokenSeq;
  return (
    <section class="verdict bad" role="alert" data-testid="verdict" data-ok="false">
      <h2>{first !== undefined ? `Tampered: event #${first} doesn't match` : 'Not valid'}</h2>
      <ul>
        {r.problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {result.changes.length > 0 && (
        <>
          <p>
            <strong>What changed:</strong>
          </p>
          <ul class="mono small">
            {result.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
