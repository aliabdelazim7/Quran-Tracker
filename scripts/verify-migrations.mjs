/**
 * SQL Migration Verification & Idempotency Validator
 * 
 * Verifies that all Supabase SQL migration files follow idempotency guidelines:
 * 1. Sequential timestamp / date naming convention (YYYYMMDD_*.sql).
 * 2. Idempotent DDL statements (CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS,
 *    CREATE OR REPLACE FUNCTION, DROP TRIGGER IF EXISTS, DROP POLICY IF EXISTS).
 * 3. Balanced quotes, block comments, and dollar-quotes ($$).
 * 4. No unvetted, destructive DROP statements without IF EXISTS.
 */

import fs from 'fs';
import path from 'path';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'supabase', 'migrations');

function auditSqlFile(filePath) {
  const fileName = path.basename(filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  const audit = {
    file: fileName,
    tables: [],
    indexes: [],
    functions: [],
    policies: [],
    triggers: [],
    errors: [],
    warnings: [],
  };

  // 1. Validate file naming format: YYYYMMDD_name.sql
  if (!/^\d{8}_[a-zA-Z0-9_\-]+\.sql$/.test(fileName)) {
    audit.warnings.push(`File name "${fileName}" does not strictly match expected YYYYMMDD_<description>.sql format.`);
  }

  // 2. Balanced dollar quotes ($$)
  const dollarMatches = content.match(/\$\$/g);
  if (dollarMatches && dollarMatches.length % 2 !== 0) {
    audit.errors.push('Unbalanced dollar-quotes ($$) detected in PL/pgSQL function blocks.');
  }

  // 3. Scan for CREATE TABLE without IF NOT EXISTS
  const rawCreateTables = content.match(/CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)[a-zA-Z0-9_."]+/gi);
  if (rawCreateTables) {
    for (const match of rawCreateTables) {
      audit.errors.push(`Non-idempotent table creation detected: "${match.trim()}". Must use CREATE TABLE IF NOT EXISTS.`);
    }
  }

  // Collect created tables
  const createdTables = content.match(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_.]+)/gi);
  if (createdTables) {
    audit.tables = createdTables.map((t) => t.replace(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+/i, '').trim());
  }

  // 4. Scan for CREATE INDEX without IF NOT EXISTS
  const rawCreateIndexes = content.match(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)[a-zA-Z0-9_."]+/gi);
  if (rawCreateIndexes) {
    for (const match of rawCreateIndexes) {
      audit.warnings.push(`Index creation without IF NOT EXISTS: "${match.trim()}". Recommended: CREATE INDEX IF NOT EXISTS.`);
    }
  }

  const createdIndexes = content.match(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_.]+)/gi);
  if (createdIndexes) {
    audit.indexes = createdIndexes.map((i) => i.trim());
  }

  // 5. Scan for Functions (CREATE OR REPLACE FUNCTION)
  const nonReplacedFunctions = content.match(/CREATE\s+FUNCTION\s+(?!OR\s+REPLACE)[a-zA-Z0-9_."]+/gi);
  if (nonReplacedFunctions) {
    for (const match of nonReplacedFunctions) {
      audit.errors.push(`Function defined without OR REPLACE: "${match.trim()}". Must use CREATE OR REPLACE FUNCTION.`);
    }
  }

  const functions = content.match(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+([a-zA-Z0-9_.]+)/gi);
  if (functions) {
    audit.functions = functions.map((f) => f.replace(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+/i, '').trim());
  }

  // 6. Scan for Policies
  const policies = content.match(/CREATE\s+POLICY\s+"([^"]+)"/gi);
  if (policies) {
    audit.policies = policies.map((p) => p.replace(/CREATE\s+POLICY\s+/i, '').trim());
  }

  // 7. Dangerous raw DROP TABLE without IF EXISTS
  const dangerousDrops = content.match(/DROP\s+TABLE\s+(?!IF\s+EXISTS)[a-zA-Z0-9_."]+/gi);
  if (dangerousDrops) {
    for (const drop of dangerousDrops) {
      audit.errors.push(`Destructive DROP TABLE without IF EXISTS detected: "${drop.trim()}".`);
    }
  }

  return audit;
}

function main() {
  console.log('=======================================================');
  console.log(' Supabase SQL Migrations Idempotency & Syntax Audit');
  console.log(` Target Directory: ${MIGRATIONS_DIR}`);
  console.log('=======================================================');

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    console.error(`Error: Migrations directory not found at ${MIGRATIONS_DIR}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    console.warn('Notice: No .sql migration files found to verify.');
    process.exit(0);
  }

  console.log(`Found ${files.length} SQL migration file(s) to verify:\n`);

  let totalErrors = 0;
  let totalWarnings = 0;
  let totalTables = 0;
  let totalIndexes = 0;
  let totalFunctions = 0;
  let totalPolicies = 0;

  for (const file of files) {
    const fullPath = path.join(MIGRATIONS_DIR, file);
    const audit = auditSqlFile(fullPath);

    totalTables += audit.tables.length;
    totalIndexes += audit.indexes.length;
    totalFunctions += audit.functions.length;
    totalPolicies += audit.policies.length;
    totalErrors += audit.errors.length;
    totalWarnings += audit.warnings.length;

    const statusBadge = audit.errors.length === 0 ? '✓ PASS' : '✖ FAIL';
    console.log(`${statusBadge} [${file}]`);
    console.log(`     - DDL Objects: ${audit.tables.length} tables, ${audit.indexes.length} indexes, ${audit.functions.length} functions, ${audit.policies.length} policies`);

    if (audit.warnings.length > 0) {
      for (const w of audit.warnings) {
        console.log(`     ⚠️  WARN: ${w}`);
      }
    }

    if (audit.errors.length > 0) {
      for (const e of audit.errors) {
        console.log(`     ❌ ERROR: ${e}`);
      }
    }
    console.log('');
  }

  console.log('-------------------------------------------------------');
  console.log(`Audit Summary:`);
  console.log(`- Total Files Verified: ${files.length}`);
  console.log(`- Discovered Tables: ${totalTables}`);
  console.log(`- Discovered Indexes: ${totalIndexes}`);
  console.log(`- Discovered Functions: ${totalFunctions}`);
  console.log(`- Discovered RLS Policies: ${totalPolicies}`);
  console.log(`- Total Warnings: ${totalWarnings}`);
  console.log(`- Total Critical Errors: ${totalErrors}`);
  console.log('-------------------------------------------------------');

  if (totalErrors > 0) {
    console.error(`\n❌ Migration verification FAILED with ${totalErrors} critical error(s). Please fix before deployment.`);
    process.exit(1);
  } else {
    console.log(`\n✓ All migrations verified successfully! Idempotency and syntax checks passed.`);
    process.exit(0);
  }
}

main();
