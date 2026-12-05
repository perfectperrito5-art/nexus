/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activities from "../activities.js";
import type * as activity from "../activity.js";
import type * as admin from "../admin.js";
import type * as annotations from "../annotations.js";
import type * as auth from "../auth.js";
import type * as auth_emailOtp from "../auth/emailOtp.js";
import type * as badges from "../badges.js";
import type * as courses from "../courses.js";
import type * as documents from "../documents.js";
import type * as events from "../events.js";
import type * as feedback from "../feedback.js";
import type * as fileOptimization from "../fileOptimization.js";
import type * as fileOptimizationMutations from "../fileOptimizationMutations.js";
import type * as fileOptimizationQueries from "../fileOptimizationQueries.js";
import type * as helpers from "../helpers.js";
<<<<<<< HEAD
import type * as legacyImportDb from "../legacyImportDb.js";
import type * as migrations from "../migrations.js";
=======
>>>>>>> 351e052 (fixed the migration size restriction)
import type * as http from "../http.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as payments from "../payments.js";
import type * as presentationConversion from "../presentationConversion.js";
import type * as presentationIssues from "../presentationIssues.js";
import type * as progress from "../progress.js";
import type * as push from "../push.js";
import type * as pushSubscriptions from "../pushSubscriptions.js";
import type * as questionBanks from "../questionBanks.js";
import type * as saved from "../saved.js";
import type * as settings from "../settings.js";
import type * as storage from "../storage.js";
import type * as tags from "../tags.js";
import type * as users from "../users.js";
import type * as year from "../year.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  activities: typeof activities;
  activity: typeof activity;
  admin: typeof admin;
  annotations: typeof annotations;
  auth: typeof auth;
  "auth/emailOtp": typeof auth_emailOtp;
  badges: typeof badges;
  courses: typeof courses;
  documents: typeof documents;
  events: typeof events;
  feedback: typeof feedback;
  fileOptimization: typeof fileOptimization;
  fileOptimizationMutations: typeof fileOptimizationMutations;
  fileOptimizationQueries: typeof fileOptimizationQueries;
  helpers: typeof helpers;
<<<<<<< HEAD
  legacyImportDb: typeof legacyImportDb;
  migrations: typeof migrations;
=======
>>>>>>> 351e052 (fixed the migration size restriction)
  http: typeof http;
  migrations: typeof migrations;
  notifications: typeof notifications;
  payments: typeof payments;
  presentationConversion: typeof presentationConversion;
  presentationIssues: typeof presentationIssues;
  progress: typeof progress;
  push: typeof push;
  pushSubscriptions: typeof pushSubscriptions;
  questionBanks: typeof questionBanks;
  saved: typeof saved;
  settings: typeof settings;
  storage: typeof storage;
  tags: typeof tags;
  users: typeof users;
  year: typeof year;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
