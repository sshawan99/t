# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Attachment Data URL & Field Validation | `firestore.rules` | 95–120 | Group chat message rules accepted `attachmentData` strings up to 380 KB without requiring all four attachment fields together or verifying that the data URL matched the declared MIME type and base64 format. | Medium | Fixed | Added `hasNoAttachment` and `hasValidAttachment` helpers so attachment metadata and payload must either all be omitted or all be present, and enforced a strict base64 `data:<mime>;base64,...` pattern matching an allowlisted MIME type. Redeployed updated rules. |
| Client-Side Attachment Rendering Guard | `src/utils/attachmentUtils.ts`, `src/components/DealModals.tsx`, `src/hooks/useEscrowStore.ts` | 83–92, 787–927, 448–458 | Rendered attachment previews, download links, and lightbox images from stored/remote `dataUrl` values without re-verifying the MIME allowlist, prefix, length limit, and base64 format at render/ingest time. | Medium | Fixed | Added `isSafeAttachmentDataUrl` and enforced it during Firestore message ingestion, before sending messages, and before rendering message attachments, pending previews, download links, or lightbox images. |
| Admin Decision Message Sync Gap | `src/hooks/useEscrowStore.ts` | 1599–1752 | System and Admin decision messages created when adding a provider to a group, approving/rejecting a deal, or issuing a refund were appended only to local state instead of being written to the deal's Firestore `messages` subcollection. | Low | Fixed | Persisted `sys-prov-*`, `admin-approve-*`, and `admin-refund-*` messages to `/deals/{firestoreId}/messages/{msgId}` whenever an authenticated Admin updates a synced deal. |
| Transitive Dependency Notice | `package.json` (`bun.lock`) | — | `bun audit` reported two transitive advisories in `@grpc/grpc-js@1.9.16` pulled indirectly by `firebase > @firebase/firestore-compat > @firebase/firestore` (not imported directly in browser SPA code). | Low | Needs Follow-Up | Left lockfile intact (no automatic downgrade/breakage via `npm audit fix`). Upgrade `firebase` in a future maintenance pass when a patched transitive release is available. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Admin Authorization & Role Isolation | `firestore.rules` | Default-deny catch-all rule blocks all unmatched paths. `isAdmin()` requires a verified Firebase email matching the bootstrapped Admin account or an existing `/admins/{uid}` record. Non-admins cannot escalate privileges or modify moderators/listings/deals. |
| OTP & PII Isolation | `firestore.rules` | `otp_requests`, `moderators`, and `deals` list/get access are strictly restricted to verified Admins (or deal owners for their own deals). Customer and moderator OTP requests are write-only creates with server-time TTL bounds (<= 1 hour). |
| Message Integrity & Role Spoofing | `firestore.rules` | Messages can only be created under existing deals (`exists(...)`), require server timestamps (`request.time`), are immutable (`update/delete: false`), and restrict unauthenticated senders strictly to `role in ['req', 'prov']`. |
| XSS & Dangerous Browser APIs | `src/` | Verified zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `window.alert`, or `window.open`. All user text renders safely via React bindings. |
| Credentials & Secrets | `src/` | Verified zero hardcoded private API keys, service credentials, or private keys in source code. Standard public Firebase client config is used with server-side Firestore Security Rules. |
| Fee & Escrow Calculations | `src/utils/escrowLogic.test.ts` | Verified 9/9 unit tests covering the fee tiers (35 SAR for <= 1,000 SAR, 4% for > 1,000 SAR, plus 15% VAT on fees), full release payout, and refund deduction math. |

## PoC Verification

### Malicious or Unpaired Attachment Payload in Group Chat

#### Summary
| Field | Value |
|---|---|
| Issue Type | Improper Input & Attachment URL Validation |
| Impact | Medium |
| Affected File | `firestore.rules:95-120`, `src/utils/attachmentUtils.ts:83-92`, `src/components/DealModals.tsx:787` |
| Test Scenario | Direct Firestore write with `{ who: "x", role: "req", text: "", attachmentMime: "image/png", attachmentName: "pic.png", attachmentSize: 100, attachmentData: "javascript:alert(1)" }` or `data:text/html;base64,PHNjcmlwdD4=`, or omitting one of the four attachment fields. |

#### How It Was Fixed
Firestore Security Rules now require all four attachment fields to be present together or absent together, allow only approved image/PDF/TXT MIME types, and validate that `attachmentData` starts with `data:<declaredMime>;base64,` followed strictly by base64 characters. On the client, `isSafeAttachmentDataUrl` re-validates every attachment before storing, sending, rendering, or offering it for download.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Test payload arrives at `/deals/{dealId}/messages/{msgId}` create rule (`firestore.rules:251`) | Enters `isValidDealMessage(incoming())` |
| 2 | `hasNoAttachment(data)` returns `false` because attachment keys exist; `hasValidAttachment(data)` checks all 4 keys, MIME allowlist, size limit, and regex `'^data:' + data.attachmentMime + ';base64,[A-Za-z0-9+/=]+$'` (`firestore.rules:102-109`) | Rejected by Firestore rules |
| 3 | Even if an unsafe payload entered local state or legacy cache, `onSnapshot` (`src/hooks/useEscrowStore.ts:449-458`) and `ChatDealModal` (`src/components/DealModals.tsx:787,841,927`) call `isSafeAttachmentDataUrl(dataUrl, mimeType)` before ingesting or rendering `<img>` / `<a href>` | **Handled Safely** (dropped/not rendered) |

#### Conclusion
**Fix Verified** - Neither mismatched/non-base64 URLs nor unpaired attachment fields can pass Firestore validation or be rendered in group chat previews or download links.

### Unauthenticated Role Spoofing in Deal Group Chat

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sender Role Enforcement |
| Impact | High |
| Affected File | `firestore.rules:251-261` |
| Test Scenario | An unauthenticated client attempts to write a message to `/deals/{dealId}/messages/{msgId}` with `role: "admin"`, `role: "moderator"`, or `role: "sys"`. |

#### How It Was Fixed
The `messages` subcollection `create` rule evaluates authentication state and strictly constrains unauthenticated writes to `role in ['req', 'prov']`, reserving `admin`, `moderator`, and system messages for authorized callers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated write request arrives with `role: "admin"` at `/deals/{dealId}/messages/{msgId}` | Enters `allow create` rule (`firestore.rules:251`) |
| 2 | `isAdmin()` is `false`; `isVerifiedUser()` is `false`; fallback branch checks `!isSignedIn() && incoming().role in ['req', 'prov']` (`firestore.rules:260`) | Evaluates to `false` |
| 3 | Firestore rejects the write before storing the document | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unauthenticated clients cannot impersonate Admin, Moderator, or System messages in any deal group chat.
