import path from 'node:path';
import yauzl from 'yauzl';

const MAX_ENTRIES = 300;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_SINGLE_FILE_BYTES = 1024 * 1024; // 1 MB
const MAX_TEXT_READ_BYTES = 32 * 1024; // 32 KB per file
const MAX_TOTAL_TEXT_BYTES = 256 * 1024; // 256 KB total text read

const IGNORED_DIRS = ['node_modules/', '.git/', 'dist/', 'build/', '__pycache__/', '.venv/', 'venv/'];
const SECRET_FILE_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /(^|\/)id_rsa/i,
  /credentials\.json$/i,
];
const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.pdf', '.doc', '.docx',
  '.xls', '.xlsx', '.zip', '.tar', '.gz', '.exe', '.dll', '.so', '.dylib', '.bin',
  '.mp3', '.mp4', '.mov', '.wav', '.woff', '.woff2', '.ttf', '.otf', '.class', '.jar',
]);
const EXT_TO_TECH = {
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.jsx': 'React / JSX',
  '.ts': 'TypeScript',
  '.tsx': 'React / TypeScript',
  '.py': 'Python',
  '.java': 'Java',
  '.go': 'Go',
  '.rs': 'Rust',
  '.cs': 'C#',
  '.cpp': 'C++',
  '.css': 'CSS',
  '.html': 'HTML',
  '.sql': 'SQL',
  '.json': 'JSON',
  '.yml': 'YAML',
  '.yaml': 'YAML',
};

function isUnsafeEntryName(entryName) {
  if (!entryName || typeof entryName !== 'string') return true;
  if (entryName.includes('\0')) return true;
  const normalized = entryName.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return true;
  const parts = normalized.split('/');
  if (parts.some((p) => p === '..')) return true;
  return false;
}

function isSymlink(entry) {
  // Unix mode is stored in the upper 16 bits of externalFileAttributes
  const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
  return mode === 0o120000;
}

function isIgnored(normalizedName) {
  return IGNORED_DIRS.some((dir) => normalizedName.includes(dir));
}

function isSecretFile(normalizedName) {
  return SECRET_FILE_PATTERNS.some((rx) => rx.test(normalizedName));
}

function readEntryTextBounded(zipfile, entry, maxBytes) {
  return new Promise((resolve, reject) => {
    zipfile.openReadStream(entry, (err, stream) => {
      if (err) return reject(err);
      const chunks = [];
      let total = 0;
      stream.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          stream.destroy();
          resolve(Buffer.concat(chunks).toString('utf8').slice(0, maxBytes));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('end', () => {
        resolve(Buffer.concat(chunks).toString('utf8'));
      });
      stream.on('error', reject);
    });
  });
}

/**
 * Safely inspect a project ZIP archive without extracting to disk or executing any code.
 */
export function inspectProjectZip(filePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, validateEntrySizes: true }, (openErr, zipfile) => {
      if (openErr) {
        return reject(new Error(`Unable to read project ZIP archive: ${openErr.message}`));
      }

      const files = [];
      const technologies = new Set();
      const configFiles = [];
      const testFiles = [];
      let skippedBinaryCount = 0;
      let skippedSecretCount = 0;
      let rejectedEntries = 0;
      let readmePreview = '';
      let readmeQuality = 'Not found';
      let totalUncompressed = 0;
      let totalTextRead = 0;
      let entryCount = 0;
      let aborted = false;

      const failAndClose = (message) => {
        if (aborted) return;
        aborted = true;
        try {
          zipfile.close();
        } catch {
          // ignore
        }
        reject(new Error(message));
      };

      zipfile.on('error', (err) => failAndClose(`Corrupted or invalid ZIP archive: ${err.message}`));

      zipfile.on('entry', async (entry) => {
        if (aborted) return;
        entryCount += 1;

        if (entryCount > MAX_ENTRIES) {
          return failAndClose(`Project ZIP exceeds maximum entry limit of ${MAX_ENTRIES} files.`);
        }

        const rawName = entry.fileName || '';
        const normalizedName = rawName.replace(/\\/g, '/');

        if (isUnsafeEntryName(rawName)) {
          rejectedEntries += 1;
          return failAndClose('Project ZIP rejected due to unsafe path traversal entry.');
        }

        if (isSymlink(entry)) {
          rejectedEntries += 1;
          return failAndClose('Project ZIP rejected because symlinks are not supported.');
        }

        // Skip directories
        if (normalizedName.endsWith('/')) {
          zipfile.readEntry();
          return;
        }

        if (isIgnored(normalizedName)) {
          zipfile.readEntry();
          return;
        }

        totalUncompressed += entry.uncompressedSize || 0;
        if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
          return failAndClose('Project ZIP uncompressed size exceeds the 25 MB safety limit.');
        }

        if (isSecretFile(normalizedName)) {
          skippedSecretCount += 1;
          zipfile.readEntry();
          return;
        }

        const ext = path.extname(normalizedName).toLowerCase();
        const baseName = path.basename(normalizedName).toLowerCase();

        if (EXT_TO_TECH[ext]) {
          technologies.add(EXT_TO_TECH[ext]);
        }

        if (
          ['package.json', 'requirements.txt', 'pyproject.toml', 'dockerfile', 'docker-compose.yml', 'pom.xml', 'go.mod'].includes(
            baseName
          )
        ) {
          configFiles.push(normalizedName);
        }

        if (/(^|\/)(__tests__|tests?)\/|\.(test|spec)\.[a-z0-9]+$/i.test(normalizedName)) {
          testFiles.push(normalizedName);
        }

        if (files.length < 60) {
          files.push(normalizedName);
        }

        if (BINARY_EXTS.has(ext)) {
          skippedBinaryCount += 1;
          zipfile.readEntry();
          return;
        }

        // Read bounded preview of README or package.json only (avoid reading arbitrary sensitive code)
        const shouldInspectText =
          (baseName === 'readme.md' || baseName === 'readme.txt' || baseName === 'package.json') &&
          entry.uncompressedSize <= MAX_SINGLE_FILE_BYTES &&
          totalTextRead < MAX_TOTAL_TEXT_BYTES;

        if (shouldInspectText) {
          try {
            const text = await readEntryTextBounded(zipfile, entry, MAX_TEXT_READ_BYTES);
            totalTextRead += text.length;

            if (baseName.startsWith('readme')) {
              const trimmed = text.trim();
              if (trimmed.length >= 250) readmeQuality = 'Detailed';
              else if (trimmed.length >= 60) readmeQuality = 'Basic';
              else if (trimmed.length > 0) readmeQuality = 'Minimal';
              readmePreview = trimmed.slice(0, 600);
            }

            if (baseName === 'package.json') {
              try {
                const pkg = JSON.parse(text);
                const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
                for (const depName of Object.keys(deps)) {
                  const low = depName.toLowerCase();
                  if (low === 'react') technologies.add('React');
                  if (low === 'express') technologies.add('Express.js');
                  if (low === 'mongoose' || low === 'mongodb') technologies.add('MongoDB');
                  if (low === 'next') technologies.add('Next.js');
                  if (low === 'tailwindcss') technologies.add('Tailwind CSS');
                  if (low === 'vite') technologies.add('Vite');
                  if (low === 'vitest' || low === 'jest') technologies.add('Testing');
                  if (low === 'typescript') technologies.add('TypeScript');
                }
              } catch {
                // Ignore invalid package.json
              }
            }
          } catch {
            // Skip unreadable entry safely
          }
        }

        zipfile.readEntry();
      });

      zipfile.on('end', () => {
        if (aborted) return;
        resolve({
          inspectedAt: new Date().toISOString(),
          totalEntries: entryCount,
          sampledFiles: files,
          technologies: Array.from(technologies).sort(),
          configFiles: configFiles.slice(0, 15),
          testFileCount: testFiles.length,
          testFilesSample: testFiles.slice(0, 10),
          skippedBinaryCount,
          skippedSecretCount,
          rejectedEntries,
          readmeQuality,
          readmePreview: readmePreview || 'Not found',
          caveat:
            'Static archive inspection only. No uploaded code was executed, so runtime behavior, compilation, and test execution cannot be verified by this inspection.',
        });
      });

      zipfile.readEntry();
    });
  });
}
