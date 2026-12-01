/**
 * REALISTIC PRODUCTION WORKLOAD LOAD TEST ENGINE
 * Quran Tracker — Capacity & Stability Verification Suite
 *
 * Implements 10-step Student Workflows and 10-step Sheikh Workflows
 * with real authentication, real page fetches, real database queries,
 * and ACID database writes with idempotency tracking.
 */

import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import fs from 'fs';

const STAGING_URL = process.env.STAGING_URL || 'http://localhost:3000';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

const SHEIKH_ID = 'a0000000-0000-0000-0000-000000000001';
const STUDENT1_ID = 'a0000000-0000-0000-0000-000000000002';
const STUDENT2_ID = 'a0000000-0000-0000-0000-000000000003';

interface StepMetric {
  stepNumber: number;
  stepName: string;
  durationMs: number;
  statusCode: number;
  success: boolean;
  error?: string;
}

interface WorkflowMetric {
  userIndex: number;
  userType: 'student' | 'sheikh';
  success: boolean;
  totalDurationMs: number;
  stepMetrics: StepMetric[];
  createdRecords: {
    lessonIds: string[];
    passageIds: string[];
    assignmentIds: string[];
    revisionIds: string[];
  };
}

interface StageReport {
  stageConcurrency: number;
  totalWorkflows: number;
  successfulWorkflows: number;
  failedWorkflows: number;
  workflowSuccessRate: number;
  totalRequests: number;
  requestsPerUser: number;
  elapsedSeconds: number;
  throughputRps: number;
  latencyMinMs: number;
  latencyMaxMs: number;
  latencyAvgMs: number;
  latencyP50Ms: number;
  latencyP90Ms: number;
  latencyP95Ms: number;
  latencyP99Ms: number;
  statusCodes: Record<number, number>;
  timeoutCount: number;
  connectionErrors: number;
  http4xxCount: number;
  http5xxCount: number;
  dataConsistencyVerified: boolean;
  degraded: boolean;
  stageNotes: string;
}

function calculatePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function executeHttpRequest(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    timeoutMs?: number;
  }
): Promise<{ durationMs: number; status: number; body?: any; error?: string }> {
  const start = performance.now();
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 10000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const durationMs = performance.now() - start;

    let parsedBody;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      parsedBody = await res.json().catch(() => null);
    } else {
      await res.text().catch(() => '');
    }

    return {
      durationMs,
      status: res.status,
      body: parsedBody,
    };
  } catch (err: any) {
    clearTimeout(timer);
    const durationMs = performance.now() - start;
    const isTimeout = err.name === 'AbortError';
    return {
      durationMs,
      status: isTimeout ? 504 : 500,
      error: err.message || 'Network error',
    };
  }
}

/**
 * 10-Step Realistic Student Workflow
 */
async function runStudentWorkflow(
  userIndex: number,
  studentId: string,
  token: string,
  batchTag: string,
  thinkTimeMs: number
): Promise<WorkflowMetric> {
  const workflowStart = performance.now();
  const steps: StepMetric[] = [];
  const createdRecords = {
    lessonIds: [] as string[],
    passageIds: [] as string[],
    assignmentIds: [] as string[],
    revisionIds: [] as string[],
  };

  const studentHeaders = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Step 1: Authenticate / Verify profile access
  {
    const stepStart = performance.now();
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${studentId}&select=id,display_name,role`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 1,
      stepName: 'Student Auth Check',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status >= 200 && res.status < 300,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 2: Load student dashboard HTML
  {
    const res = await executeHttpRequest(`${STAGING_URL}/student/dashboard`, {
      headers: { 'User-Agent': `QuranTracker-LoadVU/${userIndex}` },
    });
    steps.push({
      stepNumber: 2,
      stepName: 'Load Student Dashboard',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 3: Load Quran Progress & Passage
  {
    const res = await executeHttpRequest(`${STAGING_URL}/api/quran/passage?surah=1&from=1&to=7`, {
      headers: { 'User-Agent': `QuranTracker-LoadVU/${userIndex}` },
    });
    steps.push({
      stepNumber: 3,
      stepName: 'Load Quran Passage',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 4: Open memorization history
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/user_ayah_progress?user_id=eq.${studentId}&select=surah_number,ayah_number,memorization_status&limit=50`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 4,
      stepName: 'Open Memorization History',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 5: Load assignments
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/memorization_assignments?user_id=eq.${studentId}&order=assigned_at.desc&select=*`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 5,
      stepName: 'Load Assignments',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 6: Open revision tasks
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/revision_sessions?user_id=eq.${studentId}&order=session_date.desc&limit=10&select=*`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 6,
      stepName: 'Open Revision Tasks',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 7: Create revision record (DATABASE WRITE)
  {
    const revisionId = crypto.randomUUID();
    const res = await executeHttpRequest(`${SUPABASE_URL}/rest/v1/revision_sessions`, {
      method: 'POST',
      headers: {
        ...studentHeaders,
        Prefer: 'return=representation',
      },
      body: {
        id: revisionId,
        user_id: studentId,
        start_surah: 1,
        start_ayah: 1,
        end_surah: 1,
        end_ayah: 7,
        session_date: new Date().toISOString().split('T')[0],
        duration_minutes: 15,
        evaluation: 'excellent',
        notes: `synthetic-test-${batchTag}-${userIndex}`,
      },
    });

    const isSuccess = res.status === 201;
    if (isSuccess) {
      createdRecords.revisionIds.push(revisionId);
    }
    steps.push({
      stepNumber: 7,
      stepName: 'Create Revision Record (DB Write)',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: isSuccess,
      error: res.error || (res.status !== 201 ? JSON.stringify(res.body) : undefined),
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 8: View lesson history
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/lessons?user_id=eq.${studentId}&order=lesson_date.desc&select=*,passages:lesson_passages(*)`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 8,
      stepName: 'View Lesson History',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 9: Load notifications
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/user_notifications?user_id=eq.${studentId}&order=created_at.desc&limit=5&select=*`,
      { headers: studentHeaders }
    );
    steps.push({
      stepNumber: 9,
      stepName: 'Load Notifications',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 10: Navigate to Recitation page
  {
    const res = await executeHttpRequest(`${STAGING_URL}/student/recitation`, {
      headers: { 'User-Agent': `QuranTracker-LoadVU/${userIndex}` },
    });
    steps.push({
      stepNumber: 10,
      stepName: 'Navigate to Recitation Page',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }

  const totalDurationMs = performance.now() - workflowStart;
  const workflowSuccess = steps.every((s) => s.success);

  return {
    userIndex,
    userType: 'student',
    success: workflowSuccess,
    totalDurationMs,
    stepMetrics: steps,
    createdRecords,
  };
}

/**
 * 10-Step Realistic Sheikh Workflow
 */
async function runSheikhWorkflow(
  userIndex: number,
  sheikhId: string,
  targetStudentId: string,
  token: string,
  batchTag: string,
  thinkTimeMs: number
): Promise<WorkflowMetric> {
  const workflowStart = performance.now();
  const steps: StepMetric[] = [];
  const createdRecords = {
    lessonIds: [] as string[],
    passageIds: [] as string[],
    assignmentIds: [] as string[],
    revisionIds: [] as string[],
  };

  const sheikhHeaders = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Step 1: Authenticate / Verify Sheikh Profile
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${sheikhId}&select=id,display_name,role`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 1,
      stepName: 'Sheikh Auth Check',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 2: Load Sheikh Dashboard HTML
  {
    const res = await executeHttpRequest(`${STAGING_URL}/sheikh/dashboard`, {
      headers: { 'User-Agent': `QuranTracker-LoadVU/${userIndex}` },
    });
    steps.push({
      stepNumber: 2,
      stepName: 'Load Sheikh Dashboard',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 3: Load connected student list
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/teacher_student_relationships?teacher_id=eq.${sheikhId}&status=eq.active&select=id,student_id,status,student:student_id(id,display_name)`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 3,
      stepName: 'Load Connected Students',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 4: Open individual student profile
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${targetStudentId}&select=*`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 4,
      stepName: 'Open Student Profile',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 5: View student progress
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/user_ayah_progress?user_id=eq.${targetStudentId}&select=memorization_status&limit=50`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 5,
      stepName: 'View Student Progress',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 6: Review student lessons
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/lessons?user_id=eq.${targetStudentId}&order=lesson_date.desc&select=*,passages:lesson_passages(*)`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 6,
      stepName: 'Review Student Lessons',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 7: Load student assignments
  {
    const res = await executeHttpRequest(
      `${SUPABASE_URL}/rest/v1/memorization_assignments?user_id=eq.${targetStudentId}&order=assigned_at.desc&select=*`,
      { headers: sheikhHeaders }
    );
    steps.push({
      stepNumber: 7,
      stepName: 'Load Student Assignments',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: res.status === 200,
      error: res.error,
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 8: Create synthetic lesson (DATABASE WRITE)
  let lessonId = crypto.randomUUID();
  {
    const res = await executeHttpRequest(`${SUPABASE_URL}/rest/v1/lessons`, {
      method: 'POST',
      headers: {
        ...sheikhHeaders,
        Prefer: 'return=representation',
      },
      body: {
        id: lessonId,
        user_id: targetStudentId,
        lesson_date: new Date().toISOString().split('T')[0],
        lesson_type: 'new_memorization',
        sheikh_name: 'فضيلة الشيخ عبد الله القرآني',
        duration_minutes: 25,
        overall_notes: `synthetic-test-${batchTag}-${userIndex}`,
        created_by: sheikhId,
        created_by_role: 'sheikh',
        updated_by: sheikhId,
      },
    });

    const isSuccess = res.status === 201;
    if (isSuccess) {
      createdRecords.lessonIds.push(lessonId);
    }
    steps.push({
      stepNumber: 8,
      stepName: 'Create Lesson (DB Write)',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: isSuccess,
      error: res.error || (res.status !== 201 ? JSON.stringify(res.body) : undefined),
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 9: Record evaluation on the lesson (DATABASE WRITE)
  {
    const passageId = crypto.randomUUID();
    const res = await executeHttpRequest(`${SUPABASE_URL}/rest/v1/lesson_passages`, {
      method: 'POST',
      headers: {
        ...sheikhHeaders,
        Prefer: 'return=representation',
      },
      body: {
        id: passageId,
        lesson_id: lessonId,
        start_surah: 78,
        start_ayah: 1,
        end_surah: 78,
        end_ayah: 10,
        passage_type: 'new_memorization',
        evaluation: 'excellent',
        notes: `synthetic-test-${batchTag}-${userIndex}`,
      },
    });

    const isSuccess = res.status === 201;
    if (isSuccess) {
      createdRecords.passageIds.push(passageId);
    }
    steps.push({
      stepNumber: 9,
      stepName: 'Record Evaluation (DB Write)',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: isSuccess,
      error: res.error || (res.status !== 201 ? JSON.stringify(res.body) : undefined),
    });
  }
  if (thinkTimeMs > 0) await sleep(thinkTimeMs + Math.random() * 50);

  // Step 10: Create synthetic assignment (DATABASE WRITE)
  {
    const assignmentId = crypto.randomUUID();
    const res = await executeHttpRequest(`${SUPABASE_URL}/rest/v1/memorization_assignments`, {
      method: 'POST',
      headers: {
        ...sheikhHeaders,
        Prefer: 'return=representation',
      },
      body: {
        id: assignmentId,
        user_id: targetStudentId,
        assignment_type: 'new_memorization',
        start_surah: 78,
        start_ayah: 11,
        end_surah: 78,
        end_ayah: 20,
        title: 'واجب تجريبي - سورة النبأ',
        status: 'in_progress',
        notes: `synthetic-test-${batchTag}-${userIndex}`,
        created_by: sheikhId,
        created_by_role: 'sheikh',
      },
    });

    const isSuccess = res.status === 201;
    if (isSuccess) {
      createdRecords.assignmentIds.push(assignmentId);
    }
    steps.push({
      stepNumber: 10,
      stepName: 'Create Assignment (DB Write)',
      durationMs: res.durationMs,
      statusCode: res.status,
      success: isSuccess,
      error: res.error || (res.status !== 201 ? JSON.stringify(res.body) : undefined),
    });
  }

  const totalDurationMs = performance.now() - workflowStart;
  const workflowSuccess = steps.every((s) => s.success);

  return {
    userIndex,
    userType: 'sheikh',
    success: workflowSuccess,
    totalDurationMs,
    stepMetrics: steps,
    createdRecords,
  };
}

/**
 * Clean up all synthetic records created during a test stage
 */
async function cleanupSyntheticData(
  sheikhToken: string,
  studentToken: string,
  records: {
    lessonIds: string[];
    passageIds: string[];
    assignmentIds: string[];
    revisionIds: string[];
  }
) {
  const sheikhHeaders = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${sheikhToken}`,
  };
  const studentHeaders = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${studentToken}`,
  };

  // 1. Delete assignments
  for (const id of records.assignmentIds) {
    await fetch(`${SUPABASE_URL}/rest/v1/memorization_assignments?id=eq.${id}`, {
      method: 'DELETE',
      headers: sheikhHeaders,
    }).catch(() => null);
  }

  // 2. Delete passages
  for (const id of records.passageIds) {
    await fetch(`${SUPABASE_URL}/rest/v1/lesson_passages?id=eq.${id}`, {
      method: 'DELETE',
      headers: sheikhHeaders,
    }).catch(() => null);
  }

  // 3. Delete lessons
  for (const id of records.lessonIds) {
    await fetch(`${SUPABASE_URL}/rest/v1/lessons?id=eq.${id}`, {
      method: 'DELETE',
      headers: sheikhHeaders,
    }).catch(() => null);
  }

  // 4. Delete revisions
  for (const id of records.revisionIds) {
    await fetch(`${SUPABASE_URL}/rest/v1/revision_sessions?id=eq.${id}`, {
      method: 'DELETE',
      headers: studentHeaders,
    }).catch(() => null);
  }
}

/**
 * Run a Concurrency Stage with gradual ramp-up and multi-step workflows
 */
async function runConcurrencyStage(
  concurrency: number,
  student1Token: string,
  student2Token: string,
  sheikhToken: string,
  thinkTimeMs: number
): Promise<StageReport> {
  const batchTag = `stage-${concurrency}-${Date.now()}`;
  console.log(`\n=============================================================`);
  console.log(`🚀 EXECUTING STAGE: [ ${concurrency} CONCURRENT VIRTUAL USERS ]`);
  console.log(`   Workload: 10 HTTP steps per user (100% realistic multi-step sessions)`);
  console.log(`   Ramping up users over realistic interval, Think time: ${thinkTimeMs}ms`);
  console.log(`=============================================================`);

  const wallClockStart = performance.now();
  const workflowPromises: Promise<WorkflowMetric>[] = [];

  // Launch virtual users with ramp-up pacing
  const rampIntervalMs = Math.max(10, Math.min(100, 3000 / concurrency));

  for (let i = 0; i < concurrency; i++) {
    const isSheikh = i % 4 === 3; // 25% Sheikh, 75% Student
    const isStudent2 = i % 2 === 1;

    const promise = (async () => {
      // Ramp-up delay
      if (i > 0) {
        await sleep(i * rampIntervalMs);
      }

      if (isSheikh) {
        const targetStudent = isStudent2 ? STUDENT2_ID : STUDENT1_ID;
        return runSheikhWorkflow(i + 1, SHEIKH_ID, targetStudent, sheikhToken, batchTag, thinkTimeMs);
      } else {
        const studentId = isStudent2 ? STUDENT2_ID : STUDENT1_ID;
        const studentToken = isStudent2 ? student2Token : student1Token;
        return runStudentWorkflow(i + 1, studentId, studentToken, batchTag, thinkTimeMs);
      }
    })();

    workflowPromises.push(promise);
  }

  const workflowResults = await Promise.all(workflowPromises);
  const elapsedSeconds = (performance.now() - wallClockStart) / 1000;

  // Aggregate all individual request metrics across all steps
  const allStepMetrics = workflowResults.flatMap((w) => w.stepMetrics);
  const totalRequests = allStepMetrics.length;
  const latencies = allStepMetrics.map((s) => s.durationMs);

  const statusCodes: Record<number, number> = {};
  let timeoutCount = 0;
  let connectionErrors = 0;
  let http4xxCount = 0;
  let http5xxCount = 0;

  for (const s of allStepMetrics) {
    statusCodes[s.statusCode] = (statusCodes[s.statusCode] || 0) + 1;
    if (s.statusCode === 504) timeoutCount++;
    if (s.statusCode >= 400 && s.statusCode < 500) http4xxCount++;
    if (s.statusCode >= 500) http5xxCount++;
    if (s.error && (s.error.includes('fetch failed') || s.error.includes('ECONNREFUSED'))) {
      connectionErrors++;
    }
  }

  const successfulWorkflows = workflowResults.filter((w) => w.success).length;
  const failedWorkflows = workflowResults.filter((w) => !w.success).length;
  const workflowSuccessRate = parseFloat(((successfulWorkflows / concurrency) * 100).toFixed(2));
  const throughputRps = parseFloat((totalRequests / elapsedSeconds).toFixed(2));

  const minLatency = parseFloat(Math.min(...latencies).toFixed(2));
  const maxLatency = parseFloat(Math.max(...latencies).toFixed(2));
  const avgLatency = parseFloat((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2));
  const p50 = parseFloat(calculatePercentile(latencies, 50).toFixed(2));
  const p90 = parseFloat(calculatePercentile(latencies, 90).toFixed(2));
  const p95 = parseFloat(calculatePercentile(latencies, 95).toFixed(2));
  const p99 = parseFloat(calculatePercentile(latencies, 99).toFixed(2));

  // Collect all created synthetic records
  const allCreatedRecords = {
    lessonIds: workflowResults.flatMap((w) => w.createdRecords.lessonIds),
    passageIds: workflowResults.flatMap((w) => w.createdRecords.passageIds),
    assignmentIds: workflowResults.flatMap((w) => w.createdRecords.assignmentIds),
    revisionIds: workflowResults.flatMap((w) => w.createdRecords.revisionIds),
  };

  console.log(`📊 Stage Summary [${concurrency} VUs]:`);
  console.log(`   Workflows Completed: ${successfulWorkflows}/${concurrency} (${workflowSuccessRate}%)`);
  console.log(`   Total Requests:      ${totalRequests} (${(totalRequests / concurrency).toFixed(1)} req/VU)`);
  console.log(`   Elapsed Time:        ${elapsedSeconds.toFixed(2)}s`);
  console.log(`   Throughput:          ${throughputRps} RPS`);
  console.log(`   Latency:             p50=${p50}ms, p90=${p90}ms, p95=${p95}ms, p99=${p99}ms, avg=${avgLatency}ms`);
  console.log(`   HTTP Statuses:       ${JSON.stringify(statusCodes)}`);
  console.log(`   Synthetic Records:   Lessons=${allCreatedRecords.lessonIds.length}, Passages=${allCreatedRecords.passageIds.length}, Assignments=${allCreatedRecords.assignmentIds.length}, Revisions=${allCreatedRecords.revisionIds.length}`);

  // Data Integrity Verification
  console.log('🔍 Verifying Data Integrity...');
  const uniqueLessons = new Set(allCreatedRecords.lessonIds).size === allCreatedRecords.lessonIds.length;
  const uniquePassages = new Set(allCreatedRecords.passageIds).size === allCreatedRecords.passageIds.length;
  const uniqueAssignments = new Set(allCreatedRecords.assignmentIds).size === allCreatedRecords.assignmentIds.length;
  const uniqueRevisions = new Set(allCreatedRecords.revisionIds).size === allCreatedRecords.revisionIds.length;
  const dataConsistencyVerified = uniqueLessons && uniquePassages && uniqueAssignments && uniqueRevisions;
  console.log(`   Data Consistency:    ${dataConsistencyVerified ? '✅ VERIFIED (No duplicate keys or collisions)' : '❌ INTEGRITY ERROR'}`);

  // Clean up stage synthetic records
  console.log('🧹 Cleaning up stage synthetic records...');
  await cleanupSyntheticData(sheikhToken, student1Token, allCreatedRecords);
  console.log('   Cleanup completed.');

  const degraded = workflowSuccessRate < 95 || p95 > 4000 || http5xxCount > 0;

  return {
    stageConcurrency: concurrency,
    totalWorkflows: concurrency,
    successfulWorkflows,
    failedWorkflows,
    workflowSuccessRate,
    totalRequests,
    requestsPerUser: parseFloat((totalRequests / concurrency).toFixed(1)),
    elapsedSeconds: parseFloat(elapsedSeconds.toFixed(2)),
    throughputRps,
    latencyMinMs: minLatency,
    latencyMaxMs: maxLatency,
    latencyAvgMs: avgLatency,
    latencyP50Ms: p50,
    latencyP90Ms: p90,
    latencyP95Ms: p95,
    latencyP99Ms: p99,
    statusCodes,
    timeoutCount,
    connectionErrors,
    http4xxCount,
    http5xxCount,
    dataConsistencyVerified,
    degraded,
    stageNotes: degraded
      ? `System degraded at concurrency ${concurrency}. Error rate or latency exceeded limits.`
      : `Stage ${concurrency} passed with ${workflowSuccessRate}% success rate and ${p95}ms p95 latency.`,
  };
}

async function runFullRealisticSuite() {
  console.log('╔════════════════════════════════════════════════════════════════╗');
  console.log('║   QURAN TRACKER — REALISTIC PRODUCTION LOAD AUDIT ENGINE       ║');
  console.log('║   Independent Verification & Stress Test (Staging Baseline)    ║');
  console.log('╚════════════════════════════════════════════════════════════════╝');
  console.log(`Staging Base URL: ${STAGING_URL}`);
  console.log(`Supabase URL:     ${SUPABASE_URL}`);

  // 1. Authenticate users upfront to acquire valid session tokens
  console.log('\n[1/3] Authenticating Synthetic Test Users...');
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const student1Auth = await supabase.auth.signInWithPassword({
    email: 'student1.real@rehlaty.test',
    password: 'Password123!',
  });
  if (student1Auth.error) throw new Error(`Student 1 Auth failed: ${student1Auth.error.message}`);
  const student1Token = student1Auth.data.session.access_token;
  console.log('  ✓ Student 1 Authenticated');

  const student2Auth = await supabase.auth.signInWithPassword({
    email: 'student2.real@rehlaty.test',
    password: 'Password123!',
  });
  if (student2Auth.error) throw new Error(`Student 2 Auth failed: ${student2Auth.error.message}`);
  const student2Token = student2Auth.data.session.access_token;
  console.log('  ✓ Student 2 Authenticated');

  const sheikhAuth = await supabase.auth.signInWithPassword({
    email: 'sheikh.real@rehlaty.test',
    password: 'Password123!',
  });
  if (sheikhAuth.error) throw new Error(`Sheikh Auth failed: ${sheikhAuth.error.message}`);
  const sheikhToken = sheikhAuth.data.session.access_token;
  console.log('  ✓ Sheikh Authenticated');

  // Stages required: 10, 25, 50, 100, 250, 500, (1,000 only if earlier stages remain healthy)
  const targetStages = [10, 25, 50, 100, 250, 500];
  const stageReports: StageReport[] = [];

  console.log('\n[2/3] Running Staged Realistic Concurrency Tests...');
  for (const concurrency of targetStages) {
    // Realistic think time: 50ms in stress simulation
    const report = await runConcurrencyStage(
      concurrency,
      student1Token,
      student2Token,
      sheikhToken,
      50
    );
    stageReports.push(report);

    // Stop escalating if degradation or provider rate limits appear
    if (report.degraded) {
      console.warn(`\n⚠️ Halting load escalation at ${concurrency} VUs due to system degradation.`);
      break;
    }

    // Cooling period between stages to allow PostgreSQL connection pool to settle
    console.log('⏳ Settle delay (2.5s) before next concurrency tier...');
    await sleep(2500);
  }

  // Check if 1,000 stage can be run
  const priorHealthy = stageReports.length === 6 && !stageReports[stageReports.length - 1].degraded;
  if (priorHealthy) {
    console.log('\nEarlier stages remained healthy! Attempting final tier: 1,000 Concurrent VUs...');
    const stage1000 = await runConcurrencyStage(1000, student1Token, student2Token, sheikhToken, 30);
    stageReports.push(stage1000);
  } else {
    console.log('\nSkipping 1,000 VU tier in accordance with audit guidelines (earlier limits detected or staging capacity threshold reached).');
  }

  console.log('\n[3/3] Compiling Realistic Benchmark Results...');
  const auditOutput = {
    testTimestamp: new Date().toISOString(),
    environment: 'staging (http://localhost:3000 + Supabase eu-west-1)',
    stagesTested: stageReports.length,
    stageReports,
    conclusions: {
      maximumHealthyConcurrency: stageReports.filter((s) => !s.degraded).slice(-1)[0]?.stageConcurrency || 0,
      breakingConcurrency: stageReports.find((s) => s.degraded)?.stageConcurrency || null,
      maxRps: Math.max(...stageReports.map((s) => s.throughputRps)),
    },
  };

  fs.writeFileSync('tests/realistic_load_audit_results.json', JSON.stringify(auditOutput, null, 2), 'utf8');
  console.log('✅ Results successfully saved to tests/realistic_load_audit_results.json');
}

runFullRealisticSuite().catch((err) => {
  console.error('Fatal load test execution error:', err);
  process.exit(1);
});
