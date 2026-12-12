#!/usr/bin/env node
/**
 * Resolves the preferred Xcode DEVELOPER_DIR for this workspace (preferring
 * /Applications/Xcode_27.app when installed, or IOS_DEVELOPER_DIR / DEVELOPER_DIR)
 * without mutating the machine-wide `xcode-select` setting.
 *
 * Can be imported as an ESM helper or executed directly as a command wrapper:
 *   node scripts/xcode-env.mjs -- npx expo run:ios
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.release.local');

const PREFERRED_XCODE_APPS = [
  '/Applications/Xcode_27.app',
  '/Applications/xcode_27.app',
];

function expandHome(rawPath) {
  if (!rawPath) return '';
  if (rawPath === '~') return os.homedir();
  if (rawPath.startsWith('~/')) {
    return path.join(os.homedir(), rawPath.slice(2));
  }
  return path.resolve(ROOT_DIR, rawPath);
}

function normalizeDeveloperDir(rawPath) {
  if (!rawPath) return '';
  const expanded = expandHome(rawPath.trim());
  if (!expanded) return '';
  const nested = path.join(expanded, 'Contents', 'Developer');
  if (fs.existsSync(path.join(nested, 'usr', 'bin', 'xcodebuild'))) {
    return nested;
  }
  if (fs.existsSync(path.join(expanded, 'usr', 'bin', 'xcodebuild'))) {
    return expanded;
  }
  return '';
}

function readEnvReleaseLocal() {
  const loaded = {};
  if (!fs.existsSync(ENV_LOCAL_PATH)) return loaded;
  const content = fs.readFileSync(ENV_LOCAL_PATH, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) loaded[key] = val;
  }
  return loaded;
}

/**
 * Returns { developerDir, source, configuredInvalidPath }.
 * Priority:
 *   1. process.env.IOS_DEVELOPER_DIR / process.env.DEVELOPER_DIR
 *   2. .env.release.local IOS_DEVELOPER_DIR
 *   3. /Applications/Xcode_27.app (auto-detected)
 *   4. System default (xcode-select -p)
 */
export function resolveXcodeDeveloperDir(envMap = null) {
  if (process.platform !== 'darwin') {
    return { developerDir: '', source: 'non-darwin', configuredInvalidPath: '' };
  }

  const fileEnv = envMap ?? readEnvReleaseLocal();
  const explicitRaw =
    process.env.IOS_DEVELOPER_DIR?.trim() ||
    process.env.DEVELOPER_DIR?.trim() ||
    fileEnv.IOS_DEVELOPER_DIR?.trim() ||
    '';

  if (explicitRaw) {
    const normalized = normalizeDeveloperDir(explicitRaw);
    if (normalized) {
      const source = process.env.IOS_DEVELOPER_DIR?.trim()
        ? 'env:IOS_DEVELOPER_DIR'
        : process.env.DEVELOPER_DIR?.trim()
          ? 'env:DEVELOPER_DIR'
          : '.env.release.local:IOS_DEVELOPER_DIR';
      return { developerDir: normalized, source, configuredInvalidPath: '' };
    }
    return {
      developerDir: '',
      source: 'invalid',
      configuredInvalidPath: explicitRaw,
    };
  }

  for (const appPath of PREFERRED_XCODE_APPS) {
    const normalized = normalizeDeveloperDir(appPath);
    if (normalized) {
      return {
        developerDir: normalized,
        source: `auto:${path.basename(appPath)}`,
        configuredInvalidPath: '',
      };
    }
  }

  return { developerDir: '', source: 'system-default', configuredInvalidPath: '' };
}

export function detectXcodeVersion(developerDir = '') {
  if (process.platform !== 'darwin') return '';
  const env = developerDir
    ? { ...process.env, DEVELOPER_DIR: developerDir }
    : process.env;
  const res = spawnSync('xcodebuild', ['-version'], {
    env,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (res.status !== 0) return '';
  return (res.stdout || '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' · ');
}

function runCli() {
  const rawArgs = process.argv.slice(2);
  const sepIdx = rawArgs.indexOf('--');
  const cmdArgs = sepIdx === -1 ? rawArgs : rawArgs.slice(sepIdx + 1);
  if (cmdArgs.length === 0) {
    console.error('Uso: node scripts/xcode-env.mjs -- <comando> [args...]');
    process.exit(1);
  }

  const { developerDir, configuredInvalidPath } = resolveXcodeDeveloperDir();
  if (configuredInvalidPath) {
    console.error(
      `✖ IOS_DEVELOPER_DIR / DEVELOPER_DIR no apunta a un Xcode válido: ${configuredInvalidPath}`
    );
    process.exit(1);
  }

  const env = developerDir
    ? { ...process.env, DEVELOPER_DIR: developerDir }
    : { ...process.env };

  if (developerDir) {
    const version = detectXcodeVersion(developerDir);
    console.log(
      `▸ Usando ${version || 'Xcode'} (${developerDir})`
    );
  }

  const [cmd, ...args] = cmdArgs;
  const res = spawnSync(cmd, args, {
    env,
    stdio: 'inherit',
  });
  if (res.error) {
    console.error(`✖ Error ejecutando "${cmd}": ${res.error.message}`);
    process.exit(1);
  }
  process.exit(res.status ?? 0);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename)
) {
  runCli();
}
