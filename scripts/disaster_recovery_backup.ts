/**
 * Disaster Recovery & Business Continuity Backup Utility
 * 'رحلتي مع القرآن' (Quran Tracker)
 * 
 * Exports application tables to JSON and SQL insert formats for offsite cold storage
 * archival (AWS S3, Cloudflare R2, or secure offline storage).
 * Generates an integrity manifest with SHA-256 checksums per table.
 * 
 * Usage:
 *   node scripts/disaster_recovery_backup.ts [--format json|sql|both] [--out-dir path] [--dry-run]
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

// Automatically load local .env files if process.env is missing keys
function loadEnvFiles() {
  const envFiles = ['.env.local', '.env'];
  for (const envFile of envFiles) {
    const fullPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx !== -1) {
          const key = trimmed.substring(0, eqIdx).trim();
          let val = trimmed.substring(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  }
}

loadEnvFiles();

// Table manifest to back up in order of referential dependency
const BACKUP_TABLES = [
  'profiles',
  'teacher_student_relationships',
  'relationship_permissions',
  'teacher_invitations',
  'memorization_assignments',
  'user_ayah_progress',
  'lessons',
  'lesson_passages',
  'revision_sessions',
  'reading_sessions',
  'user_settings',
  'user_achievements',
  'user_notifications',
  'push_subscriptions',
  'motivational_messages',
  'audit_logs',
  'ai_recitation_sessions',
  'ai_recitation_findings',
  'quran_surahs',
  'quran_ayahs',
];

interface TableBackupResult {
  tableName: string;
  rowCount: number;
  sha256: string;
  jsonFile?: string;
  sqlFile?: string;
  status: 'success' | 'skipped' | 'failed';
  error?: string;
}

interface BackupManifest {
  backupId: string;
  timestamp: string;
  supabaseUrl: string;
  tables: Record<string, TableBackupResult>;
  totalRecords: number;
  overallStatus: 'COMPLETED' | 'PARTIAL' | 'FAILED';
  durationMs: number;
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  let format: 'json' | 'sql' | 'both' = 'both';
  let outDir = path.resolve(process.cwd(), 'backups', `dr-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--format' && args[i + 1]) {
      format = args[i + 1] as any;
      i++;
    } else if (args[i] === '--out-dir' && args[i + 1]) {
      outDir = path.resolve(args[i + 1]);
      i++;
    } else if (args[i] === '--dry-run') {
      dryRun = true;
    }
  }

  return { format, outDir, dryRun };
}

function escapeSqlValue(val: any): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function generateSqlInserts(tableName: string, rows: any[]): string {
  if (rows.length === 0) return `-- No records in public.${tableName}\n`;

  const columns = Object.keys(rows[0]);
  const quotedColumns = columns.map((col) => `"${col}"`).join(', ');

  const sqlStatements: string[] = [
    `-- Disaster Recovery Table Export: public.${tableName}`,
    `-- Exported at: ${new Date().toISOString()}`,
    `-- Record count: ${rows.length}`,
    '',
  ];

  // Batch inserts in groups of 50 for database safety
  const BATCH_SIZE = 50;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const valueTuples = chunk
      .map((row) => `(${columns.map((col) => escapeSqlValue(row[col])).join(', ')})`)
      .join(',\n  ');

    sqlStatements.push(
      `INSERT INTO public."${tableName}" (${quotedColumns})\nVALUES\n  ${valueTuples}\nON CONFLICT DO NOTHING;\n`
    );
  }

  return sqlStatements.join('\n');
}

async function runBackup() {
  const startTime = Date.now();
  const { format, outDir, dryRun } = parseCliArgs();

  console.log('=======================================================');
  console.log(' Quran Tracker — Disaster Recovery Backup Runner');
  console.log('=======================================================');
  console.log(`- Mode: ${dryRun ? 'DRY RUN (no filesystem write)' : 'LIVE EXPORT'}`);
  console.log(`- Format: ${format}`);
  console.log(`- Destination: ${outDir}`);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ycdaunpbtwxofbnakeek.supabase.co';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mock-anon-key';

  console.log(`- Supabase Endpoint: ${supabaseUrl}`);
  console.log(`- Auth Mode: ${process.env.SUPABASE_SERVICE_ROLE_KEY ? 'Service Role Key (Full Bypass)' : 'Anon Public Key'}`);

  if (!dryRun && !fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const manifest: BackupManifest = {
    backupId: `dr-${Date.now()}`,
    timestamp: new Date().toISOString(),
    supabaseUrl,
    tables: {},
    totalRecords: 0,
    overallStatus: 'COMPLETED',
    durationMs: 0,
  };

  let totalExportedRecords = 0;
  let hasFailures = false;

  console.log('\n▶ Exporting application tables:');

  for (const table of BACKUP_TABLES) {
    process.stdout.write(`  ⏳ ${table}... `);
    try {
      const { data, error } = await supabase
        .from(table)
        .select('*');

      if (error) {
        process.stdout.write(`❌ ERROR (${error.message})\n`);
        manifest.tables[table] = {
          tableName: table,
          rowCount: 0,
          sha256: '',
          status: 'failed',
          error: error.message,
        };
        hasFailures = true;
        continue;
      }

      const rows = data || [];
      const jsonContent = JSON.stringify(rows, null, 2);
      const sha256 = crypto.createHash('sha256').update(jsonContent).digest('hex');

      totalExportedRecords += rows.length;

      let jsonFileName: string | undefined;
      let sqlFileName: string | undefined;

      if (!dryRun) {
        if (format === 'json' || format === 'both') {
          jsonFileName = `${table}.json`;
          fs.writeFileSync(path.join(outDir, jsonFileName), jsonContent, 'utf8');
        }

        if (format === 'sql' || format === 'both') {
          sqlFileName = `${table}.sql`;
          const sqlContent = generateSqlInserts(table, rows);
          fs.writeFileSync(path.join(outDir, sqlFileName), sqlContent, 'utf8');
        }
      }

      manifest.tables[table] = {
        tableName: table,
        rowCount: rows.length,
        sha256,
        jsonFile: jsonFileName,
        sqlFile: sqlFileName,
        status: 'success',
      };

      process.stdout.write(`✓ (${rows.length} records, sha256: ${sha256.substring(0, 8)}...)\n`);
    } catch (err: any) {
      process.stdout.write(`❌ EXCEPTION (${err.message})\n`);
      manifest.tables[table] = {
        tableName: table,
        rowCount: 0,
        sha256: '',
        status: 'failed',
        error: err.message,
      };
      hasFailures = true;
    }
  }

  manifest.durationMs = Date.now() - startTime;
  manifest.totalRecords = totalExportedRecords;
  manifest.overallStatus = hasFailures ? 'PARTIAL' : 'COMPLETED';

  if (!dryRun) {
    const manifestPath = path.join(outDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  }

  console.log('\n=======================================================');
  console.log(` Backup Finished in ${(manifest.durationMs / 1000).toFixed(2)}s`);
  console.log(` Status: ${manifest.overallStatus}`);
  console.log(` Total Records Saved: ${totalExportedRecords}`);
  if (!dryRun) {
    console.log(` Manifest Saved: ${path.join(outDir, 'manifest.json')}`);
  }
  console.log('=======================================================');

  if (hasFailures && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn('\n⚠️ Note: Some user-scoped tables may have returned 0 records due to public anon key RLS restrictions.');
    console.warn('  For full production database backups, provide SUPABASE_SERVICE_ROLE_KEY in environment.');
  }
}

runBackup().catch((err) => {
  console.error('Fatal backup error:', err);
  process.exit(1);
});
