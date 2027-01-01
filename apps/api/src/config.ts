import { z } from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  /** If absent, the API runs on the in-memory store (dev only; refused in production). */
  DATABASE_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(32).optional(),
  /** If absent, explanation checks use the offline rubric checker only. */
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("claude-opus-5-5"),
  /**
   * The founder's approval to send children's answers to the external AI provider (decision D3).
   * Until it is "true", the explanation check never calls the provider, even with a key set
   * (findings register CR96): a name typed into an answer is not removed by the redaction.
   */
  EXTERNAL_AI_APPROVED: z.enum(["true", "false"]).optional(),
  AI_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),
  /** Shorter than the phone waits (3 s, decision D9), so no answer is paid for that nobody waits for. */
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(2_500),
  CONSENT_POLICY_VERSION: z.string().default("2026-11"),
  PACKS_DIR: z.string().optional(),
  UTC_OFFSET_MINUTES: z.coerce.number().int().default(180),
  /** Explicit override for local/staging E2E. Refused when SERVING_CHILDREN is set. */
  ALLOW_DRAFT_CONTENT: z.enum(["true", "false"]).optional(),
  /** Set on every deployment real children use (decision D8): unsafe settings then stop the start. */
  SERVING_CHILDREN: z.enum(["true", "false"]).optional(),
  /**
   * Teacher classes on a deployment for real children: off until it is settled who is legally responsible for the data, the
   * school or DuniaLab (decision D7).
   */
  SCHOOL_CLASSES_APPROVED: z.enum(["true", "false"]).optional(),
  /**
   * Set when the API runs behind a reverse proxy, so rate limits see each visitor's address rather
   * than the proxy's (Express "trust proxy": a hop count such as 1, or "true"). Unset by default.
   */
  TRUST_PROXY: z.string().optional(),
  /** Where parents open the web app: the start of links in emails. */
  APP_URL: z.string().url().default("http://localhost:5173"),
});

export interface RateLimits {
  /** Wrong passwords per account before sign-in is refused for a while. */
  loginFailuresPerAccount: { max: number; windowMs: number };
  /** Sign-in attempts per network address. Generous: a whole school may share one address. */
  loginAttemptsPerAddress: { max: number; windowMs: number };
  /** New accounts per network address. */
  registrationsPerAddress: { max: number; windowMs: number };
  /** Tries at one child's secret pictures: there are only 220 choices. */
  pictureChecksPerChild: { max: number; windowMs: number };
  /** Class codes one parent may try, right or wrong. */
  classCodeTriesPerParent: { max: number; windowMs: number };
  /** Reset emails to one account. Over it, the answer is the same but no email is sent. */
  resetEmailsPerAccount: { max: number; windowMs: number };
  /** Reset requests and used links per network address. */
  resetsPerAddress: { max: number; windowMs: number };
  /**
   * Online (paid) explanation checks per parent account (findings register CR7). Over it, the
   * child still gets feedback, from the offline rubric checker.
   */
  aiChecksPerParent: { max: number; windowMs: number };
  /** Online checks for the whole deployment: a spending stop. Over it, every check is local. */
  aiChecksPerDeployment: { max: number; windowMs: number };
  /** Online checks one parent account may have running at the same moment. */
  aiConcurrentPerParent: number;
}

const MINUTE = 60_000;

/** Production limits (findings register S9, CR7). */
export const DEFAULT_RATE_LIMITS: RateLimits = {
  loginFailuresPerAccount: { max: 5, windowMs: 15 * MINUTE },
  loginAttemptsPerAddress: { max: 30, windowMs: 15 * MINUTE },
  registrationsPerAddress: { max: 10, windowMs: 60 * MINUTE },
  pictureChecksPerChild: { max: 10, windowMs: 15 * MINUTE },
  classCodeTriesPerParent: { max: 20, windowMs: 15 * MINUTE },
  resetEmailsPerAccount: { max: 3, windowMs: 60 * MINUTE },
  resetsPerAddress: { max: 30, windowMs: 60 * MINUTE },
  // A pilot child explains about three times a mission; 40 an hour covers siblings on one account.
  aiChecksPerParent: { max: 40, windowMs: 60 * MINUTE },
  aiChecksPerDeployment: { max: 1_000, windowMs: 60 * MINUTE },
  aiConcurrentPerParent: 2,
};

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  databaseUrl?: string;
  jwtSecret: string;
  aiEnabled: boolean;
  /** Decision D3 approved: only then may a child's answer go to the external provider (CR96). */
  externalAiApproved: boolean;
  aiModel: string;
  aiConfidenceThreshold: number;
  aiTimeoutMs: number;
  consentPolicyVersion: string;
  packsDir?: string;
  utcOffsetMinutes: number;
  /** Draft (not teacher-approved) packs may be served only outside production. */
  allowDraftContent: boolean;
  /** Teacher classes are offered (decision D7). */
  classesEnabled: boolean;
  rateLimits: RateLimits;
  /** Where parents open the web app (links in emails). */
  appUrl: string;
  /** Express "trust proxy" setting; undefined = do not trust forwarded addresses. */
  trustProxy?: string | number | boolean;
}

const DEV_JWT_SECRET = "dev-only-secret-change-me-dev-only-secret";

export const CONFIG_DEFAULTS: AppConfig = {
  env: "development",
  port: 3000,
  jwtSecret: DEV_JWT_SECRET,
  aiEnabled: false,
  externalAiApproved: false,
  aiModel: "claude-opus-5-5",
  aiConfidenceThreshold: 0.75,
  aiTimeoutMs: 2_500,
  consentPolicyVersion: "2026-11",
  utcOffsetMinutes: 180,
  allowDraftContent: true,
  classesEnabled: true,
  rateLimits: DEFAULT_RATE_LIMITS,
  appUrl: "http://localhost:5173",
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const e = Env.parse(env);
  const production = e.NODE_ENV === "production";
  // Real data => real secret. The public dev secret is only for in-memory, local-only runs.
  if ((production || e.DATABASE_URL) && !e.JWT_SECRET) {
    throw new Error("JWT_SECRET (>= 32 chars) is required in production or whenever DATABASE_URL is set");
  }
  if (production && !e.DATABASE_URL) throw new Error("DATABASE_URL is required in production");
  if (e.SERVING_CHILDREN === "true") {
    if (!production) throw new Error("SERVING_CHILDREN=true needs NODE_ENV=production");
    if (e.ALLOW_DRAFT_CONTENT === "true") throw new Error("ALLOW_DRAFT_CONTENT=true is refused with SERVING_CHILDREN=true: children only get teacher-approved lessons");
    if (!e.APP_URL.startsWith("https://")) throw new Error("SERVING_CHILDREN=true needs APP_URL to be the web app's https address (it is used in emails)");
  }
  return {
    env: e.NODE_ENV,
    port: e.PORT,
    ...(e.DATABASE_URL ? { databaseUrl: e.DATABASE_URL } : {}),
    jwtSecret: e.JWT_SECRET ?? DEV_JWT_SECRET,
    aiEnabled: Boolean(e.ANTHROPIC_API_KEY),
    classesEnabled: e.SERVING_CHILDREN !== "true" || e.SCHOOL_CLASSES_APPROVED === "true",
    externalAiApproved: e.EXTERNAL_AI_APPROVED === "true",
    aiModel: e.AI_MODEL,
    aiConfidenceThreshold: e.AI_CONFIDENCE_THRESHOLD,
    aiTimeoutMs: e.AI_TIMEOUT_MS,
    consentPolicyVersion: e.CONSENT_POLICY_VERSION,
    ...(e.PACKS_DIR ? { packsDir: e.PACKS_DIR } : {}),
    utcOffsetMinutes: e.UTC_OFFSET_MINUTES,
    allowDraftContent: e.ALLOW_DRAFT_CONTENT ? e.ALLOW_DRAFT_CONTENT === "true" : !production,
    rateLimits: DEFAULT_RATE_LIMITS,
    appUrl: e.APP_URL,
    ...(e.TRUST_PROXY ? { trustProxy: parseTrustProxy(e.TRUST_PROXY) } : {}),
  };
}

function parseTrustProxy(value: string): string | number | boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}
