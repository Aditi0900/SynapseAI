import { execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';

const execFileAsync = promisify(execFile);

let pythonAvailable = null;
let pythonCmd = null;

function getVenvPython() {
  return path.resolve(process.cwd(), 'python', 'venv', 'bin', 'python3');
}

function getPythonScript() {
  return path.resolve(process.cwd(), 'python', 'processor.py');
}

async function findPython() {
  if (pythonAvailable !== null) return pythonCmd;

  const venvPython = getVenvPython();
  // Check venv first
  try {
    if (fs.existsSync(venvPython)) {
      await execFileAsync(venvPython, ['--version']);
      pythonCmd = venvPython;
      pythonAvailable = true;
      return pythonCmd;
    }
  } catch { /* python not found in venv */ }

  // Check system python3
  try {
    await execFileAsync('python3', ['--version']);
    pythonCmd = 'python3';
    pythonAvailable = true;
    return pythonCmd;
  } catch {
    try {
      await execFileAsync('python', ['--version']);
      pythonCmd = 'python';
      pythonAvailable = true;
      return pythonCmd;
    } catch {
      pythonAvailable = false;
      return null;
    }
  }
}

export async function processDocumentWithPython(filePath, fileName, fileType) {
  const cmd = await findPython();
  if (!cmd) {
    return { used: false, reason: 'Python not available' };
  }

  const input = JSON.stringify({ filePath, fileName, fileType });

  try {
    const { stdout } = await execFileAsync(cmd, [getPythonScript()], {
      input,
      maxBuffer: 100 * 1024 * 1024,
      timeout: 60000, // 60s max — unstructured model downloads shouldn't block ingest
    });

    const result = JSON.parse(stdout);
    if (result.error) {
      return { used: false, reason: result.error };
    }

    return { used: true, ...result };
  } catch (err) {
    return { used: false, reason: err.message };
  }
}
