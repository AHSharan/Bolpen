import * as ed from '@noble/ed25519';
import type { Answers } from './answers';
import { canonicalJSON } from './canonical';
import { ChainResult, verifyChain } from './chain';
import type { BolpenEvent, SessionHeader } from './events';
import { hexToBytes, sha256Canonical, sha256Hex } from './hash';
import type { Paper } from './paper';

export const BUNDLE_FORMAT = 'bolpen-bundle-1';

export interface AudioEntry {
  utteranceId: string;
  sha256: string;
  durationMs: number;
}

export interface SubmissionInfo {
  id: string;
  submittedAt: string;
  signature: string; // hex, Ed25519 over signedPayload()
  centreKey: string; // hex raw public key
  centreName: string;
}

export interface Bundle {
  format: typeof BUNDLE_FORMAT;
  header: SessionHeader;
  paper: Paper;
  answers: Answers;
  events: BolpenEvent[];
  finalHash: string;
  audioIndex: AudioEntry[];
  submission?: SubmissionInfo;
}

/** What the centre signs. chainHead is the genesis hash (the session header's hash). */
export function signedPayload(p: { submissionId: string; finalHash: string; chainHead: string; submittedAt: string }): string {
  return canonicalJSON({ chainHead: p.chainHead, finalHash: p.finalHash, submissionId: p.submissionId, submittedAt: p.submittedAt });
}

export async function keyFingerprint(publicKeyHex: string): Promise<string> {
  return (await sha256Hex(hexToBytes(publicKeyHex))).slice(0, 16);
}

export interface VerifyReport {
  ok: boolean;
  chain: ChainResult;
  paperOk: boolean;
  answersOk: boolean;
  finalHashOk: boolean;
  submitted: boolean;
  signatureOk: boolean | null;
  keyMatches: boolean | null;
  eventCount: number;
  voiceUtterances: number;
  typedUtterances: number;
  centreKeyFingerprint: string | null;
  problems: string[];
}

/**
 * Checks a bundle end to end: the hash chain, the paper hash, the answers hash
 * recorded in the submit event, the final hash, and (if submitted) the centre signature.
 * `trustedKeyHex` is the centre key the verifier trusts (from /api/centre-key).
 */
export async function verifyBundle(bundle: Bundle, trustedKeyHex?: string | null): Promise<VerifyReport> {
  const problems: string[] = [];
  const events = Array.isArray(bundle.events) ? bundle.events : [];
  const chain = await verifyChain(bundle.header, events);
  if (!chain.ok) problems.push(`Tampered: ${chain.reason}.`);

  const paperOk = (await sha256Canonical(bundle.paper)) === bundle.header?.paperHash;
  if (!paperOk) problems.push('The question paper does not match the one recorded at the start.');

  const last = events[events.length - 1];
  const finalHashOk = !!last && last.hash === bundle.finalHash;
  if (!finalHashOk) problems.push('The final fingerprint does not match the last event.');

  const submitEv = [...events].reverse().find((e) => e.type === 'submit');
  let answersOk = false;
  if (submitEv) {
    answersOk = submitEv.data.answersHash === (await sha256Canonical(bundle.answers));
    if (!answersOk) problems.push(`The answers do not match the ones recorded in the submit event (#${submitEv.seq}).`);
  } else {
    problems.push('There is no submit event.');
  }

  let signatureOk: boolean | null = null;
  let keyMatches: boolean | null = null;
  let centreKeyFingerprint: string | null = null;
  const sub = bundle.submission;
  if (sub) {
    try {
      centreKeyFingerprint = await keyFingerprint(sub.centreKey);
      const payload = signedPayload({
        submissionId: sub.id,
        finalHash: bundle.finalHash,
        chainHead: events[0]?.prevHash ?? '',
        submittedAt: sub.submittedAt,
      });
      signatureOk = await ed.verifyAsync(hexToBytes(sub.signature), new TextEncoder().encode(payload), hexToBytes(sub.centreKey));
    } catch {
      signatureOk = false;
    }
    if (!signatureOk) problems.push('The centre signature is not valid for this answer sheet.');
    if (trustedKeyHex) {
      keyMatches = trustedKeyHex.toLowerCase() === sub.centreKey.toLowerCase();
      if (!keyMatches) problems.push('The sheet was signed by a different centre key than the one this server trusts.');
    }
  }

  const utterances = events.filter((e) => e.type === 'utterance');
  const typedUtterances = utterances.filter((e) => e.data.source === 'typed').length;
  return {
    ok: chain.ok && paperOk && answersOk && finalHashOk && signatureOk !== false && keyMatches !== false,
    chain,
    paperOk,
    answersOk,
    finalHashOk,
    submitted: !!sub,
    signatureOk,
    keyMatches,
    eventCount: events.length,
    voiceUtterances: utterances.length - typedUtterances,
    typedUtterances,
    centreKeyFingerprint,
    problems,
  };
}
