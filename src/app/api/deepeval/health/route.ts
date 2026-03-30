import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import path from "path";

const execFileAsync = promisify(execFile);

/** Resolve the Python binary — prefer project .venv, fallback to system python3 */
function getPythonPath(): string {
  const venvPython = path.join(process.cwd(), ".venv", "bin", "python3");
  if (existsSync(venvPython)) return venvPython;
  return "python3";
}

export async function GET() {
  try {
    const pythonPath = getPythonPath();
    const { stdout } = await execFileAsync(
      pythonPath,
      ["-c", "import deepeval; print(deepeval.__version__)"],
      { timeout: 10_000 }
    );

    return NextResponse.json({
      available: true,
      version: stdout.trim(),
    });
  } catch (err) {
    return NextResponse.json({
      available: false,
      error:
        err instanceof Error ? err.message : "Python/deepeval not found",
      hint: "Install with: pip install deepeval",
    });
  }
}
