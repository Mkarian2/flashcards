# Firestore data model

All user data lives under `users/{uid}`. A signed-in user may only access their own subtree.

## Sync strategy

Every synced document (collections, cards, reviews) carries `updatedAt`, which is **always written
as `serverTimestamp()`** (rules enforce `updatedAt == request.time`). Clients first load everything
from the persistent offline cache, then listen to `where('updatedAt', '>', maxCachedUpdatedAt - margin)`.
This keeps Firestore reads tiny (only changed docs are fetched).

Because of this, collections and cards are **never hard-deleted by the app**: they are turned into
tombstones (`deleted: true`) so other devices learn about the deletion. Hard delete is still allowed by
rules (for future cleanup tools).

## Documents

### `users/{uid}` — settings
| field | type | notes |
|---|---|---|
| language | string | `'fr'` or `'en'` |
| newCardsPerDay | int | 0–1000 |
| reminderEnabled | bool | |
| reminderHour | int | 0–23, local hour |
| timezone | string | IANA tz, ≤ 64 chars |
| updatedAt | timestamp | `request.time` |
| lastReminderDay | string | **written only by the admin script** (bypasses rules); clients must not write it |

All fields required on create; on update only listed keys allowed (lastReminderDay not writable by client).

### `users/{uid}/collections/{collectionId}`
| field | type | notes |
|---|---|---|
| name | string | 0–200 chars (empty allowed only when deleted) |
| parentId | string or null | id of parent collection, null for root |
| order | number | sort key |
| ttsLang | string or null | BCP-47, ≤ 20 chars |
| deleted | bool | tombstone flag |
| createdAt | number | client ms epoch |
| updatedAt | timestamp | `request.time` |

### `users/{uid}/cards/{cardId}`
| field | type | notes |
|---|---|---|
| collectionId | string | ≤ 128 chars |
| type | string | `'basic'`, `'reversible'`, `'typed'` |
| front | string | sanitized HTML, ≤ 100 000 chars |
| back | string | sanitized HTML, ≤ 100 000 chars |
| srs | map | `{ forward: FSRSState, reverse?: FSRSState }` (FSRS state = map of numbers / null) |
| due | number | ms epoch, min due over directions. Tombstones use `9e15` |
| deleted | bool | |
| createdAt | number | client ms epoch |
| updatedAt | timestamp | `request.time` |

### `users/{uid}/reviews/{reviewId}` — append-only review log
| field | type | notes |
|---|---|---|
| cardId | string | ≤ 128 |
| collectionId | string | ≤ 128 |
| direction | string | `'forward'` or `'reverse'` |
| rating | int | 1–4 |
| state | int | 0–3, FSRS state *before* the review |
| reviewedAt | number | client ms epoch |
| day | string | local `YYYY-MM-DD`, exactly 10 chars |
| updatedAt | timestamp | `request.time` |

Create and delete allowed; update denied.

### `users/{uid}/fcmTokens/{tokenId}`
| field | type | notes |
|---|---|---|
| token | string | ≤ 4096 |
| userAgent | string | ≤ 512 |
| createdAt | timestamp | `request.time` |

Create, update (same shape), delete, read allowed for owner.

Everything else is denied.
