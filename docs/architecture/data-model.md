# Data model

Source of truth: [`apps/api/src/db/schema.ts`](../../apps/api/src/db/schema.ts). Migrations: `apps/api/drizzle/`.
Update this diagram in the same PR as any schema change.

```mermaid
erDiagram
  parents ||--o{ consents : gives
  parents ||--o{ parent_sessions : "signed in on"
  parents ||--o| password_resets : "open reset link"
  parents ||--o{ child_profiles : owns
  child_profiles ||--o{ learning_events : produces
  parents ||--o{ classes : teaches
  classes ||--o{ class_members : has
  child_profiles ||--o{ class_members : "put there by the parent"

  parents {
    uuid id PK
    text email UK
    text password_hash "scrypt"
    timestamptz created_at
  }
  parent_sessions {
    uuid id PK "ending a sign-in deletes the row"
    uuid parent_id FK
    timestamptz created_at
    timestamptz last_used_at "ends after 30 days unused"
  }
  password_resets {
    uuid parent_id PK "at most one per parent"
    text token_hash UK "SHA-256, never the link"
    timestamptz expires_at "30 minutes"
  }
  consents {
    uuid id PK
    uuid parent_id FK
    text policy_version
    text method
    timestamptz given_at
  }
  child_profiles {
    uuid id PK
    uuid parent_id FK
    text nickname "not a real name"
    int grade
    text pin_hash "picture PIN, scrypt"
    timestamptz created_at
  }
  learning_events {
    uuid event_id PK "client UUID = idempotency key"
    uuid profile_id FK
    text pack_id "scopes progress per pack"
    text skill_id
    text task_id
    text kind "choice|locate|explain|follow-up"
    bool correct
    timestamptz occurred_at "device clock"
    text context "mission|review"
    text checked_by "ai|local"
    timestamptz received_at
  }
  classes {
    uuid id PK
    uuid teacher_id FK "an ordinary account"
    text school_name "about the class, never the child"
    text class_name
    int grade
    text code UK "null when stopped"
    timestamptz code_expires_at "14 days"
    timestamptz ends_at "deleted after 31 December"
    timestamptz created_at
  }
  class_members {
    uuid id PK "the row is the teacher's permission (ADR-0014)"
    uuid class_id FK "unique with profile_id"
    uuid profile_id FK
    timestamptz joined_at
  }
```

## Deliberately NOT stored (data minimisation)

| Not stored | Why |
|---|---|
| Child's real name, date of birth, photo | Not needed for learning; ODPC guidance asks for minimal data |
| Location, device identifiers | Not needed; a parent's sign-in stores no device name or address either |
| Camera frames | Map recognition happens on the device |
| Regions a child found on the map | Kept on the phone only, per child, and removed with the child. Never the child's own region |
| Voice recordings | Narration is pre-recorded; children never record |
| Mastery status | **Derived** from `learning_events` every time (event sourcing), so it can never drift |
| Explanation text | Not stored in the MVP. The AI-vs-teacher agreement study needs a separate, consented, time-limited dataset (see DPIA) |

Adding any personal-data column needs a DPIA update and an ADR.

## Retention and deletion (to implement before the pilot)

- Parent deletes the account → `ON DELETE CASCADE` removes sign-ins, reset links, consents, profiles and events.
- A place in a class ends when the parent or teacher ends it, or when the class, the child or either account is deleted.
- Fixed retention schedule for inactive accounts: open question for the Kenyan data protection lawyer.
