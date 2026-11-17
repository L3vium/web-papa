// Lance les émulateurs Firebase en conservant les données entre deux sessions (.emulator-data/).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const dir = "./.emulator-data";
const args = ["emulators:start", "--project", "demo-papa", `--export-on-exit=${dir}`];
if (existsSync(`${dir}/firebase-export-metadata.json`)) args.push(`--import=${dir}`);

const child = spawn("firebase", args, { stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
