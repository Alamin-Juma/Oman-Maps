/**
 * Feature: a deployment marked as serving children cannot be set up unsafely (decision D8, findings A4 and A6).
 * One mark, `SERVING_CHILDREN=true` (API) or `VITE_SERVING_CHILDREN=true` (web build), refuses draft lessons.
 */
import { describe, expect, it } from "vitest";
import { loadConfig } from "@dunialab/api";
import { deploymentProblem } from "../../../apps/web/src/lib/pack-selection.js";

const live = { NODE_ENV: "production", JWT_SECRET: "s".repeat(40), DATABASE_URL: "postgres://u:p@h:5432/d", APP_URL: "https://app.example.com", SERVING_CHILDREN: "true" } as const;

describe("Feature: serving children is refused with unsafe settings", () => {
  it("Given the API serves children, When drafts are switched on by mistake, Then it does not start and says why", () => {
    expect(loadConfig(live).allowDraftContent).toBe(false); // positive control: the safe settings start
    expect(() => loadConfig({ ...live, ALLOW_DRAFT_CONTENT: "true" })).toThrow(/ALLOW_DRAFT_CONTENT.*SERVING_CHILDREN/s);
  });

  it("Given the API serves children, When it is not in production mode, or emails would link to this computer, Then it does not start", () => {
    expect(() => loadConfig({ ...live, NODE_ENV: "development" })).toThrow(/NODE_ENV=production/);
    expect(() => loadConfig({ ...live, APP_URL: undefined })).toThrow(/APP_URL/);
  });

  it("Given a rehearsal (no mark), Then drafts can still be switched on", () => {
    expect(loadConfig({ ...live, SERVING_CHILDREN: undefined, ALLOW_DRAFT_CONTENT: "true" }).allowDraftContent).toBe(true);
  });

  it("Given the web app is built for children, Then drafts or a missing API address stop the build", () => {
    const safe = { servingChildren: true, allowDraft: false, apiUrl: "https://api.example.com" };
    expect(deploymentProblem(safe)).toBeNull();
    expect(deploymentProblem({ ...safe, allowDraft: true })).toMatch(/VITE_ALLOW_DRAFT_CONTENT/);
    for (const apiUrl of [undefined, "", "http://localhost:3000", "http://api.example.com"]) expect(deploymentProblem({ ...safe, apiUrl })).toMatch(/VITE_API_URL/);
    expect(deploymentProblem({ servingChildren: false, allowDraft: true, apiUrl: undefined })).toBeNull();
  });
});
