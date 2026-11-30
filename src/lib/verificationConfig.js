/**
 * What the Shufti Pro verification step asks for, and the texts the portal shows about it. No secrets: used by the
 * server (the Shufti request, src/lib/shufti.js) and by the pages, so what the client is told matches what is asked.
 */

export const SHUFTI_PROOF_OF_ADDRESS = false; // true = ask for the utility bill again

/** What the client does in the verification step. */
export const VERIFY_ACTIONS = SHUFTI_PROOF_OF_ADDRESS
  ? 'Photograph your identity document, add your proof of address and take a quick selfie.'
  : 'Photograph your identity document and take a quick selfie.';
/** The same, as a list of what is checked (“Your ID and a selfie”). */
export const VERIFY_ITEMS = SHUFTI_PROOF_OF_ADDRESS ? 'Your ID, proof of address and a selfie' : 'Your ID and a selfie';
/** What the verification confirmed. */
export const VERIFIED_THING = SHUFTI_PROOF_OF_ADDRESS ? 'identity and address' : 'identity';

/**
 * The consent the client gives before the Shufti Pro verification opens. Shufti's own consent screen says "16 or older"
 * and its wording cannot be changed from the request, so the portal asks for this one first and switches Shufti's off.
 * Set to false to show Shufti's screen instead.
 */
export const OWN_CONSENT = true;
export const CONSENT_LEAD = 'I consent to Shufti Pro Limited using and storing my personal and biometric data, and I confirm that I’m 18 or older and I have read the';
export const CONSENT_LINKS = [
  { title: 'Privacy Policy', url: 'https://shuftipro.com/privacy-policy/' },
  { title: 'Data Processing Notice', url: '' } // add the link when there is one; without it the title is shown as text
];
